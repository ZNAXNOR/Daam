import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	createExtensionScheduler,
	createInteractionDetector,
	createLoadMonitor,
	runInBackgroundSlices,
} from "../src/utils/scheduler";

describe("cooperative background scheduler", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("yields after exceeding the 4ms per-slice budget", async () => {
		let now = 0;
		vi.spyOn(performance, "now").mockImplementation(() => now);
		let steps = 0;
		let slices = 0;

		const runPromise = runInBackgroundSlices(
			() => {
				steps += 1;
				now += 3; // 2 steps = 6ms >= 4ms budget, forces slice break
				return steps < 5;
			},
			{
				budgetMs: 4,
				onSliceComplete: () => {
					slices += 1;
				},
			},
		);

		await vi.runAllTimersAsync();
		await runPromise;

		expect(steps).toBe(5);
		expect(slices).toBeGreaterThanOrEqual(3);
	});

	it("pauses while isUserInteracting is true and resumes after 250ms cooldown", async () => {
		const detector = createInteractionDetector(250);
		let steps = 0;

		window.dispatchEvent(new Event("scroll"));
		expect(detector.isUserInteracting).toBe(true);

		const runPromise = runInBackgroundSlices(
			() => {
				steps += 1;
				return steps < 2;
			},
			{ interaction: detector },
		);

		await vi.advanceTimersByTimeAsync(150);
		expect(steps).toBe(0);
		expect(detector.isUserInteracting).toBe(true);

		await vi.advanceTimersByTimeAsync(150);
		await vi.runAllTimersAsync();
		await runPromise;

		expect(detector.isUserInteracting).toBe(false);
		expect(steps).toBe(2);
		detector.dispose();
	});

	it("yields immediately mid-slice when isInputPending returns true", async () => {
		let now = 0;
		vi.spyOn(performance, "now").mockImplementation(() => now);
		const isInputPendingMock = vi
			.fn()
			.mockReturnValueOnce(false) // pre-slice check
			.mockReturnValueOnce(false) // before step 1
			.mockReturnValueOnce(true) // after step 1 -> immediate mid-slice yield!
			.mockReturnValue(false);
		Object.defineProperty(navigator, "scheduling", {
			configurable: true,
			value: { isInputPending: isInputPendingMock },
		});

		let steps = 0;
		let slices = 0;
		const runPromise = runInBackgroundSlices(
			() => {
				steps += 1;
				now += 0.5; // well under 4ms budget
				return steps < 2;
			},
			{
				budgetMs: 4,
				onSliceComplete: () => {
					slices += 1;
				},
			},
		);

		await vi.runAllTimersAsync();
		await runPromise;

		expect(steps).toBe(2);
		expect(slices).toBe(2);
		delete (navigator as { scheduling?: unknown }).scheduling;
	});

	it("pauses P1/P2 work during longtask backoff cooldown", async () => {
		let observerCallback: PerformanceObserverCallback | null = null;
		class MockPerformanceObserver {
			static supportedEntryTypes = ["longtask"];
			constructor(cb: PerformanceObserverCallback) {
				observerCallback = cb;
			}
			observe = vi.fn();
			disconnect = vi.fn();
		}
		vi.stubGlobal("PerformanceObserver", MockPerformanceObserver);

		const loadMonitor = createLoadMonitor(150);
		(observerCallback as PerformanceObserverCallback | null)?.(
			{
				getEntries: () => [{ duration: 85 } as PerformanceEntry],
			} as PerformanceObserverEntryList,
			{} as PerformanceObserver,
		);
		expect(loadMonitor.isHostBusy()).toBe(true);

		let steps = 0;
		const runPromise = runInBackgroundSlices(
			() => {
				steps += 1;
				return false;
			},
			{ loadMonitor },
		);

		await vi.advanceTimersByTimeAsync(100);
		expect(steps).toBe(0);
		expect(loadMonitor.isHostBusy()).toBe(true);

		await vi.advanceTimersByTimeAsync(60);
		await vi.runAllTimersAsync();
		await runPromise;

		expect(loadMonitor.isHostBusy()).toBe(false);
		expect(steps).toBe(1);
		loadMonitor.dispose();
		vi.unstubAllGlobals();
	});

	it("pauses background slices when tab is hidden and resumes on visibilitychange", async () => {
		let hidden = true;
		Object.defineProperty(document, "hidden", {
			configurable: true,
			get: () => hidden,
		});
		Object.defineProperty(document, "visibilityState", {
			configurable: true,
			get: () => (hidden ? "hidden" : "visible"),
		});

		const scheduler = createExtensionScheduler();
		let ran = false;
		const p1Promise = scheduler.schedule("P1", () => {
			ran = true;
		});

		await vi.advanceTimersByTimeAsync(200);
		expect(ran).toBe(false);

		hidden = false;
		document.dispatchEvent(new Event("visibilitychange"));
		await vi.runAllTimersAsync();
		await p1Promise;

		expect(ran).toBe(true);
		scheduler.dispose();
		delete (document as { hidden?: unknown }).hidden;
		delete (document as { visibilityState?: unknown }).visibilityState;
	});

	it("executes P0 before P1 before P2 and cancels P2 on AbortController abort", async () => {
		const scheduler = createExtensionScheduler();
		const order: string[] = [];
		const p2Abort = new AbortController();

		const p2 = scheduler.schedule("P2", () => order.push("P2"), {
			signal: p2Abort.signal,
		});
		const p1 = scheduler.schedule("P1", () => order.push("P1"));
		const p0 = scheduler.schedule("P0", () => order.push("P0"));

		p2Abort.abort();
		await vi.runAllTimersAsync();
		await Promise.all([p0, p1, p2]);

		expect(order).toEqual(["P0", "P1"]);
		scheduler.dispose();
	});

	it("backs off onto macrotask timers when isInputPending repeatedly returns true", async () => {
		const yieldSpy = vi.fn(() => Promise.resolve());
		vi.stubGlobal("scheduler", { yield: yieldSpy });
		let pending = true;
		const isInputPendingMock = vi.fn(() => pending);
		Object.defineProperty(navigator, "scheduling", {
			configurable: true,
			value: { isInputPending: isInputPendingMock },
		});

		const extScheduler = createExtensionScheduler();
		let ran = false;
		const p1Promise = extScheduler.schedule("P1", () => {
			ran = true;
		});

		// Advance less than 32ms: should not have run or spun through many checks
		await vi.advanceTimersByTimeAsync(20);
		expect(ran).toBe(false);
		expect(yieldSpy).not.toHaveBeenCalled();

		// Advance across 32ms + 64ms + 100ms macrotask backoff checks while input is still pending
		await vi.advanceTimersByTimeAsync(200);
		expect(ran).toBe(false);
		expect(isInputPendingMock.mock.calls.length).toBeLessThanOrEqual(5);
		expect(yieldSpy).not.toHaveBeenCalled();

		// Clear pending input -> task runs on next macrotask wakeup
		pending = false;
		await vi.runAllTimersAsync();
		await p1Promise;

		expect(ran).toBe(true);
		extScheduler.dispose();
		delete (navigator as { scheduling?: unknown }).scheduling;
		vi.unstubAllGlobals();
	});
});
