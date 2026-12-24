export const FRAME_BUDGET_MS = 4;
export const INTERACTION_COOLDOWN_MS = 250;
export const DEFAULT_PAGE_QUIET_GRACE_MS = 1_500;
export const LONGTASK_THRESHOLD_MS = 50;
export const LONGTASK_BACKOFF_MS = 150;

interface SchedulerPostTaskOptions {
	priority?: "user-blocking" | "user-visible" | "background";
	signal?: AbortSignal;
}

interface SchedulerApi {
	postTask?: <T>(
		callback: () => T | Promise<T>,
		options?: SchedulerPostTaskOptions,
	) => Promise<T>;
	yield?: () => Promise<void>;
}

interface NavigatorScheduling {
	isInputPending?(options?: { includeContinuous?: boolean }): boolean;
}

type IdleWindow = Window & {
	requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
	cancelIdleCallback?: (handle: number) => void;
};

function getSchedulerApi(): SchedulerApi | undefined {
	return (globalThis as typeof globalThis & { scheduler?: SchedulerApi }).scheduler;
}

/**
 * Feature-detected native input-pending check. Returns `true` when the browser
 * has queued mouse, wheel, touch, or keyboard input so background slices yield
 * immediately without waiting for the 4ms budget to expire.
 */
export function isInputPending(): boolean {
	try {
		const nav =
			typeof navigator !== "undefined"
				? (navigator as Navigator & { scheduling?: NavigatorScheduling })
				: undefined;
		return Boolean(nav?.scheduling?.isInputPending?.({ includeContinuous: true }));
	} catch {
		return false;
	}
}

export interface InteractionDetector {
	readonly isUserInteracting: boolean;
	waitForCooldown(signal?: AbortSignal): Promise<void>;
	dispose(): void;
}

const INTERACTION_EVENTS = ["scroll", "wheel", "pointerdown", "keydown"] as const;

/**
 * Tracks active user scrolling and input so background harvesting yields
 * immediately and resumes only after a 250ms quiet window.
 */
export function createInteractionDetector(
	cooldownMs = INTERACTION_COOLDOWN_MS,
): InteractionDetector {
	let interacting = false;
	let disposed = false;
	let cooldownTimer: ReturnType<typeof setTimeout> | null = null;
	const waiters = new Set<() => void>();

	const flushWaiters = (): void => {
		for (const resolve of waiters) {
			resolve();
		}
		waiters.clear();
	};

	const onInteraction = (): void => {
		if (disposed) {
			return;
		}
		interacting = true;
		if (cooldownTimer !== null) {
			clearTimeout(cooldownTimer);
		}
		cooldownTimer = setTimeout(() => {
			cooldownTimer = null;
			interacting = false;
			flushWaiters();
		}, cooldownMs);
	};

	if (typeof window !== "undefined") {
		for (const eventName of INTERACTION_EVENTS) {
			window.addEventListener(eventName, onInteraction, { passive: true, capture: true });
		}
	}

	return {
		get isUserInteracting(): boolean {
			return interacting;
		},
		waitForCooldown(signal?: AbortSignal): Promise<void> {
			if (disposed || !interacting || signal?.aborted) {
				return Promise.resolve();
			}
			return new Promise((resolve) => {
				const finish = (): void => {
					signal?.removeEventListener("abort", finish);
					waiters.delete(finish);
					resolve();
				};
				waiters.add(finish);
				signal?.addEventListener("abort", finish, { once: true });
			});
		},
		dispose(): void {
			if (disposed) {
				return;
			}
			disposed = true;
			interacting = false;
			if (cooldownTimer !== null) {
				clearTimeout(cooldownTimer);
				cooldownTimer = null;
			}
			if (typeof window !== "undefined") {
				for (const eventName of INTERACTION_EVENTS) {
					window.removeEventListener(eventName, onInteraction, { capture: true });
				}
			}
			flushWaiters();
		},
	};
}

export interface LoadMonitor {
	isHostBusy(): boolean;
	waitForQuietHost(signal?: AbortSignal): Promise<void>;
	dispose(): void;
}

/**
 * Watches host-page main-thread saturation via `PerformanceObserver` (`longtask`)
 * and pauses background extension work for 150ms when the host site stalls.
 */
export function createLoadMonitor(backoffMs = LONGTASK_BACKOFF_MS): LoadMonitor {
	let busyUntil = 0;
	let disposed = false;
	let backoffTimer: ReturnType<typeof setTimeout> | null = null;
	let observer: PerformanceObserver | null = null;
	const waiters = new Set<() => void>();

	const flushWaiters = (): void => {
		for (const resolve of waiters) {
			resolve();
		}
		waiters.clear();
	};

	const markBusy = (): void => {
		if (disposed) {
			return;
		}
		const now = Date.now();
		const nextBusyUntil = now + backoffMs;
		if (nextBusyUntil <= busyUntil && backoffTimer !== null) {
			return;
		}
		busyUntil = Math.max(busyUntil, nextBusyUntil);
		if (backoffTimer !== null) {
			clearTimeout(backoffTimer);
		}
		const remaining = Math.max(0, busyUntil - now);
		backoffTimer = setTimeout(() => {
			backoffTimer = null;
			if (Date.now() >= busyUntil) {
				flushWaiters();
			} else {
				markBusy();
			}
		}, remaining);
	};

	if (typeof PerformanceObserver !== "undefined") {
		try {
			const supported = PerformanceObserver.supportedEntryTypes;
			if (!supported || supported.includes("longtask")) {
				observer = new PerformanceObserver((list) => {
					for (const entry of list.getEntries()) {
						if (entry.duration >= LONGTASK_THRESHOLD_MS) {
							markBusy();
							break;
						}
					}
				});
				observer.observe({ entryTypes: ["longtask"] });
			}
		} catch {
			observer = null;
		}
	}

	return {
		isHostBusy(): boolean {
			return !disposed && Date.now() < busyUntil;
		},
		waitForQuietHost(signal?: AbortSignal): Promise<void> {
			if (disposed || Date.now() >= busyUntil || signal?.aborted) {
				return Promise.resolve();
			}
			return new Promise((resolve) => {
				const finish = (): void => {
					signal?.removeEventListener("abort", finish);
					waiters.delete(finish);
					resolve();
				};
				waiters.add(finish);
				signal?.addEventListener("abort", finish, { once: true });
			});
		},
		dispose(): void {
			if (disposed) {
				return;
			}
			disposed = true;
			busyUntil = 0;
			if (backoffTimer !== null) {
				clearTimeout(backoffTimer);
				backoffTimer = null;
			}
			observer?.disconnect();
			observer = null;
			flushWaiters();
		},
	};
}

export interface VisibilityGate {
	readonly isVisible: boolean;
	waitForVisible(signal?: AbortSignal): Promise<void>;
	onVisibilityChange(listener: (visible: boolean) => void): () => void;
	dispose(): void;
}

/**
 * Tracks `document.visibilityState` so backgrounded tabs consume zero CPU.
 */
export function createVisibilityGate(): VisibilityGate {
	let disposed = false;
	const waiters = new Set<() => void>();
	const listeners = new Set<(visible: boolean) => void>();

	const readVisible = (): boolean => {
		if (typeof document === "undefined") {
			return true;
		}
		return !document.hidden && document.visibilityState !== "hidden";
	};

	const flushWaiters = (): void => {
		for (const resolve of waiters) {
			resolve();
		}
		waiters.clear();
	};

	const handleVisibilityChange = (): void => {
		if (disposed) {
			return;
		}
		const visible = readVisible();
		if (visible) {
			flushWaiters();
		}
		for (const listener of listeners) {
			listener(visible);
		}
	};

	if (typeof document !== "undefined") {
		document.addEventListener("visibilitychange", handleVisibilityChange);
	}

	return {
		get isVisible(): boolean {
			return readVisible();
		},
		waitForVisible(signal?: AbortSignal): Promise<void> {
			if (disposed || readVisible() || signal?.aborted) {
				return Promise.resolve();
			}
			return new Promise((resolve) => {
				const finish = (): void => {
					signal?.removeEventListener("abort", finish);
					waiters.delete(finish);
					resolve();
				};
				waiters.add(finish);
				signal?.addEventListener("abort", finish, { once: true });
			});
		},
		onVisibilityChange(listener: (visible: boolean) => void): () => void {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		dispose(): void {
			if (disposed) {
				return;
			}
			disposed = true;
			if (typeof document !== "undefined") {
				document.removeEventListener("visibilitychange", handleVisibilityChange);
			}
			listeners.clear();
			flushWaiters();
		},
	};
}

const INPUT_PENDING_BACKOFF_MS = [32, 64, 100] as const;

function sleepMacrotask(delayMs: number, signal?: AbortSignal): Promise<void> {
	if (signal?.aborted) {
		return Promise.resolve();
	}
	return new Promise<void>((resolve) => {
		const timer = setTimeout(() => {
			signal?.removeEventListener("abort", onAbort);
			resolve();
		}, delayMs);
		const onAbort = (): void => {
			clearTimeout(timer);
			resolve();
		};
		signal?.addEventListener("abort", onAbort, { once: true });
	});
}

export async function yieldToBrowser(signal?: AbortSignal): Promise<void> {
	if (signal?.aborted) {
		return;
	}
	const schedulerApi = getSchedulerApi();
	if (typeof schedulerApi?.postTask === "function") {
		try {
			await schedulerApi.postTask(() => undefined, {
				priority: "background",
				signal,
			});
		} catch {
			// Ignore AbortError when caller cancels.
		}
		return;
	}
	await new Promise<void>((resolve) => {
		const idleWindow = typeof window !== "undefined" ? (window as IdleWindow) : undefined;
		if (idleWindow?.requestIdleCallback) {
			const handle = idleWindow.requestIdleCallback(
				() => {
					signal?.removeEventListener("abort", onAbort);
					resolve();
				},
				{ timeout: 50 },
			);
			const onAbort = (): void => {
				idleWindow.cancelIdleCallback?.(handle);
				resolve();
			};
			signal?.addEventListener("abort", onAbort, { once: true });
			return;
		}
		const timer = setTimeout(() => {
			signal?.removeEventListener("abort", onAbort);
			resolve();
		}, 0);
		const onAbort = (): void => {
			clearTimeout(timer);
			resolve();
		};
		signal?.addEventListener("abort", onAbort, { once: true });
	});
}

async function runPriorityTask<T>(
	priority: "user-visible" | "background",
	task: () => T | Promise<T>,
	signal?: AbortSignal,
): Promise<T | undefined> {
	if (signal?.aborted) {
		return undefined;
	}
	const schedulerApi = getSchedulerApi();
	if (typeof schedulerApi?.postTask === "function") {
		try {
			return await schedulerApi.postTask(task, { priority, signal });
		} catch {
			return undefined;
		}
	}
	return new Promise<T | undefined>((resolve, reject) => {
		const execute = (): void => {
			signal?.removeEventListener("abort", onAbort);
			if (signal?.aborted) {
				resolve(undefined);
				return;
			}
			Promise.resolve(task()).then(resolve, reject);
		};
		const idleWindow = typeof window !== "undefined" ? (window as IdleWindow) : undefined;
		let idleHandle: number | null = null;
		let timerHandle: ReturnType<typeof setTimeout> | null = null;
		const onAbort = (): void => {
			if (idleHandle !== null) {
				idleWindow?.cancelIdleCallback?.(idleHandle);
			}
			if (timerHandle !== null) {
				clearTimeout(timerHandle);
			}
			resolve(undefined);
		};
		signal?.addEventListener("abort", onAbort, { once: true });
		if (priority === "background" && idleWindow?.requestIdleCallback) {
			idleHandle = idleWindow.requestIdleCallback(execute, { timeout: 100 });
		} else {
			timerHandle = setTimeout(execute, 0);
		}
	});
}

/**
 * Resolves only after the document has finished loading plus `graceMs`,
 * then yields to a background/idle task so initial paint and hydration stay unblocked.
 */
export async function waitForPageQuiet(
	graceMs = DEFAULT_PAGE_QUIET_GRACE_MS,
	signal?: AbortSignal,
): Promise<void> {
	if (signal?.aborted) {
		return;
	}

	if (typeof document !== "undefined" && document.readyState !== "complete") {
		await new Promise<void>((resolve) => {
			const finish = (): void => {
				if (typeof window !== "undefined") {
					window.removeEventListener("load", finish);
				}
				signal?.removeEventListener("abort", finish);
				resolve();
			};
			if (typeof window !== "undefined") {
				window.addEventListener("load", finish, { once: true });
			} else {
				resolve();
			}
			signal?.addEventListener("abort", finish, { once: true });
		});
	}

	if (signal?.aborted) {
		return;
	}

	if (graceMs > 0) {
		await new Promise<void>((resolve) => {
			const timer = setTimeout(() => {
				signal?.removeEventListener("abort", onAbort);
				resolve();
			}, graceMs);
			const onAbort = (): void => {
				clearTimeout(timer);
				resolve();
			};
			signal?.addEventListener("abort", onAbort, { once: true });
		});
	}

	if (signal?.aborted) {
		return;
	}

	await yieldToBrowser(signal);
}

export interface BackgroundSliceOptions {
	budgetMs?: number;
	interaction?: InteractionDetector;
	loadMonitor?: LoadMonitor;
	visibility?: VisibilityGate;
	signal?: AbortSignal;
	onSliceComplete?: () => void;
}

/**
 * Executes `step()` repeatedly inside <=4ms background-priority slices,
 * pausing immediately on user input, `isInputPending()`, host `longtask` backoff,
 * or when the tab is hidden.
 */
export async function runInBackgroundSlices(
	step: () => boolean,
	options: BackgroundSliceOptions = {},
): Promise<void> {
	const budgetMs = options.budgetMs ?? FRAME_BUDGET_MS;
	const { interaction, loadMonitor, visibility, signal, onSliceComplete } = options;
	let inputPendingAttempt = 0;

	while (!signal?.aborted) {
		if (visibility && !visibility.isVisible) {
			inputPendingAttempt = 0;
			await visibility.waitForVisible(signal);
			continue;
		}
		if (interaction?.isUserInteracting) {
			inputPendingAttempt = 0;
			await interaction.waitForCooldown(signal);
			continue;
		}
		if (loadMonitor?.isHostBusy()) {
			inputPendingAttempt = 0;
			await loadMonitor.waitForQuietHost(signal);
			continue;
		}
		if (isInputPending()) {
			const backoff =
				INPUT_PENDING_BACKOFF_MS[
					Math.min(inputPendingAttempt, INPUT_PENDING_BACKOFF_MS.length - 1)
				] ?? 100;
			inputPendingAttempt += 1;
			await sleepMacrotask(backoff, signal);
			continue;
		}
		inputPendingAttempt = 0;

		let hasMore = false;
		await runPriorityTask(
			"background",
			() => {
				const sliceStart = performance.now();
				hasMore = true;
				while (
					hasMore &&
					!signal?.aborted &&
					!interaction?.isUserInteracting &&
					!loadMonitor?.isHostBusy() &&
					(visibility?.isVisible ?? true)
				) {
					if (isInputPending()) {
						break;
					}
					hasMore = step();
					if (isInputPending() || performance.now() - sliceStart >= budgetMs) {
						break;
					}
				}
				onSliceComplete?.();
			},
			signal,
		);

		if (!hasMore || signal?.aborted) {
			return;
		}

		await yieldToBrowser(signal);
	}
}

export type TaskPriority = "P0" | "P1" | "P2";

interface QueuedTask {
	run: () => Promise<void>;
	signal?: AbortSignal;
	cancel: () => void;
}

export interface ExtensionScheduler {
	readonly interaction: InteractionDetector;
	readonly loadMonitor: LoadMonitor;
	readonly visibility: VisibilityGate;
	schedule<T>(
		priority: TaskPriority,
		task: () => T | Promise<T>,
		options?: { signal?: AbortSignal },
	): Promise<T | undefined>;
	runSlices(
		priority: "P1" | "P2",
		step: () => boolean,
		options?: { signal?: AbortSignal; budgetMs?: number; onSliceComplete?: () => void },
	): Promise<void>;
	cancelLane(priority: TaskPriority): void;
	cancelAll(): void;
	dispose(): void;
}

function combineSignals(a: AbortSignal, b?: AbortSignal): AbortSignal {
	if (!b) {
		return a;
	}
	const combined = new AbortController();
	const abort = (): void => combined.abort();
	if (a.aborted || b.aborted) {
		combined.abort();
		return combined.signal;
	}
	a.addEventListener("abort", abort, { once: true });
	b.addEventListener("abort", abort, { once: true });
	return combined.signal;
}

/**
 * Self-contained 3-lane in-extension priority micro-scheduler (`P0` > `P1` > `P2`)
 * that slots background work strictly into idle gaps.
 */
export function createExtensionScheduler(): ExtensionScheduler {
	const interaction = createInteractionDetector();
	const loadMonitor = createLoadMonitor();
	const visibility = createVisibilityGate();
	let disposed = false;

	const laneControllers: Record<TaskPriority, AbortController> = {
		P0: new AbortController(),
		P1: new AbortController(),
		P2: new AbortController(),
	};
	const queues: Record<TaskPriority, QueuedTask[]> = {
		P0: [],
		P1: [],
		P2: [],
	};
	let pumpPromise: Promise<void> | null = null;

	const nextLane = (): TaskPriority | null => {
		if (queues.P0.length > 0) return "P0";
		if (queues.P1.length > 0) return "P1";
		if (queues.P2.length > 0) return "P2";
		return null;
	};

	const pump = (): void => {
		if (pumpPromise || disposed) {
			return;
		}
		pumpPromise = (async () => {
			while (!disposed) {
				const lane = nextLane();
				if (!lane) {
					return;
				}
				const item = queues[lane].shift();
				if (!item) {
					continue;
				}
				if (item.signal?.aborted) {
					item.cancel();
					continue;
				}
				if (lane !== "P0") {
					let inputPendingAttempt = 0;
					while (
						!disposed &&
						!item.signal?.aborted &&
						(!visibility.isVisible ||
							interaction.isUserInteracting ||
							loadMonitor.isHostBusy() ||
							isInputPending())
					) {
						if (!visibility.isVisible) {
							inputPendingAttempt = 0;
							await visibility.waitForVisible(item.signal);
						} else if (interaction.isUserInteracting) {
							inputPendingAttempt = 0;
							await interaction.waitForCooldown(item.signal);
						} else if (loadMonitor.isHostBusy()) {
							inputPendingAttempt = 0;
							await loadMonitor.waitForQuietHost(item.signal);
						} else {
							const backoff =
								INPUT_PENDING_BACKOFF_MS[
									Math.min(
										inputPendingAttempt,
										INPUT_PENDING_BACKOFF_MS.length - 1,
									)
								] ?? 100;
							inputPendingAttempt += 1;
							await sleepMacrotask(backoff, item.signal);
						}
					}
					if (disposed || item.signal?.aborted) {
						item.cancel();
						continue;
					}
				}
				await item.run();
			}
		})().finally(() => {
			pumpPromise = null;
			if (!disposed && nextLane() !== null) {
				pump();
			}
		});
	};

	const schedule = <T>(
		priority: TaskPriority,
		task: () => T | Promise<T>,
		options: { signal?: AbortSignal } = {},
	): Promise<T | undefined> => {
		if (disposed) {
			return Promise.resolve(undefined);
		}
		const signal = combineSignals(laneControllers[priority].signal, options.signal);
		if (signal.aborted) {
			return Promise.resolve(undefined);
		}
		return new Promise<T | undefined>((resolve, reject) => {
			let settled = false;
			const finish = (value: T | undefined): void => {
				if (!settled) {
					settled = true;
					resolve(value);
				}
			};
			queues[priority].push({
				signal,
				cancel: () => finish(undefined),
				run: async () => {
					if (signal.aborted || disposed) {
						finish(undefined);
						return;
					}
					try {
						const result = await runPriorityTask(
							priority === "P0" ? "user-visible" : "background",
							task,
							signal,
						);
						finish(result);
					} catch (error) {
						if (!settled) {
							settled = true;
							reject(error);
						}
					}
				},
			});
			pump();
		});
	};

	const runSlices = async (
		priority: "P1" | "P2",
		step: () => boolean,
		options: { signal?: AbortSignal; budgetMs?: number; onSliceComplete?: () => void } = {},
	): Promise<void> => {
		const budgetMs = options.budgetMs ?? FRAME_BUDGET_MS;
		const signal = combineSignals(laneControllers[priority].signal, options.signal);
		let inputPendingAttempt = 0;

		while (!disposed && !signal.aborted) {
			if (!visibility.isVisible) {
				inputPendingAttempt = 0;
				await visibility.waitForVisible(signal);
				continue;
			}
			if (interaction.isUserInteracting) {
				inputPendingAttempt = 0;
				await interaction.waitForCooldown(signal);
				continue;
			}
			if (loadMonitor.isHostBusy()) {
				inputPendingAttempt = 0;
				await loadMonitor.waitForQuietHost(signal);
				continue;
			}
			if (isInputPending()) {
				const backoff =
					INPUT_PENDING_BACKOFF_MS[
						Math.min(inputPendingAttempt, INPUT_PENDING_BACKOFF_MS.length - 1)
					] ?? 100;
				inputPendingAttempt += 1;
				await sleepMacrotask(backoff, signal);
				continue;
			}
			inputPendingAttempt = 0;

			let hasMore = false;
			let didRunStep = false;
			await schedule(
				priority,
				() => {
					if (
						disposed ||
						signal.aborted ||
						interaction.isUserInteracting ||
						loadMonitor.isHostBusy() ||
						!visibility.isVisible ||
						isInputPending()
					) {
						hasMore = true;
						return;
					}
					const sliceStart = performance.now();
					hasMore = true;
					while (
						hasMore &&
						!disposed &&
						!signal.aborted &&
						!interaction.isUserInteracting &&
						!loadMonitor.isHostBusy() &&
						visibility.isVisible
					) {
						if (isInputPending()) {
							break;
						}
						didRunStep = true;
						hasMore = step();
						if (isInputPending() || performance.now() - sliceStart >= budgetMs) {
							break;
						}
					}
					if (didRunStep) {
						options.onSliceComplete?.();
					}
				},
				{ signal },
			);

			if (!hasMore || disposed || signal.aborted) {
				return;
			}
			if (didRunStep) {
				await yieldToBrowser(signal);
			}
		}
	};

	const cancelLane = (priority: TaskPriority): void => {
		laneControllers[priority].abort();
		laneControllers[priority] = new AbortController();
		const dropped = queues[priority].splice(0);
		for (const item of dropped) {
			item.cancel();
		}
	};

	const cancelAll = (): void => {
		cancelLane("P0");
		cancelLane("P1");
		cancelLane("P2");
	};

	const dispose = (): void => {
		if (disposed) {
			return;
		}
		disposed = true;
		cancelAll();
		interaction.dispose();
		loadMonitor.dispose();
		visibility.dispose();
	};

	return {
		interaction,
		loadMonitor,
		visibility,
		schedule,
		runSlices,
		cancelLane,
		cancelAll,
		dispose,
	};
}
