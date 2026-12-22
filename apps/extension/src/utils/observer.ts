export interface ManagedMutationObserver {
	disconnect(): void;
}

export function watchForChanges(callback: () => void): ManagedMutationObserver {
	const target = document.body ?? document.documentElement;
	if (!target) {
		return { disconnect: () => undefined };
	}

	let debounceTimer: ReturnType<typeof setTimeout> | null = null;
	let dirtyWhileHidden = false;
	let disconnected = false;

	const scheduleCallback = (): void => {
		if (disconnected) {
			return;
		}
		if (debounceTimer !== null) {
			clearTimeout(debounceTimer);
		}
		debounceTimer = setTimeout(() => {
			debounceTimer = null;
			if (!disconnected) {
				callback();
			}
		}, 800);
	};

	const handleVisibilityChange = (): void => {
		if (disconnected || document.hidden) {
			return;
		}
		if (dirtyWhileHidden) {
			dirtyWhileHidden = false;
			scheduleCallback();
		}
	};

	const observer = new MutationObserver((records) => {
		if (disconnected) {
			return;
		}
		if (document.hidden) {
			dirtyWhileHidden = true;
			return;
		}
		const pageChanged = records.some((record) => {
			if (record.type !== "childList") {
				return false;
			}
			if (record.target instanceof Element && record.target.closest("[data-daam-ui]")) {
				return false;
			}

			return Array.from(record.addedNodes)
				.concat(Array.from(record.removedNodes))
				.some((node) => {
					return !(
						node instanceof Element &&
						(node.matches("[data-daam-ui]") || node.closest("[data-daam-ui]"))
					);
				});
		});
		if (!pageChanged) {
			return;
		}

		scheduleCallback();
	});

	document.addEventListener("visibilitychange", handleVisibilityChange);
	observer.observe(target, { childList: true, subtree: true });

	return {
		disconnect(): void {
			if (disconnected) {
				return;
			}
			disconnected = true;
			if (debounceTimer !== null) {
				clearTimeout(debounceTimer);
				debounceTimer = null;
			}
			document.removeEventListener("visibilitychange", handleVisibilityChange);
			observer.disconnect();
		},
	};
}
