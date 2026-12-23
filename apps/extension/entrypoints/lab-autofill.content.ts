const SEARCH_INPUT_SELECTORS = [
	'input[type="search"]',
	'input[placeholder*="search" i]',
	'input[placeholder*="test" i]',
	'input[placeholder*="lab" i]',
	'input[aria-label*="search" i]',
	'input[name*="search" i]',
	'input[name="q"]',
	'input[type="text"]',
];

const POLL_INTERVAL_MS = 150;
const MAX_WAIT_MS = 10_000;

function extractHashQuery(hash: string): string | null {
	if (!hash || hash.length < 2) {
		return null;
	}
	const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
	const raw = params.get("daam_q")?.trim();
	return raw ? raw : null;
}

function isUsableSearchInput(element: Element): element is HTMLInputElement {
	if (!(element instanceof HTMLInputElement)) {
		return false;
	}
	if (element.disabled || element.readOnly || element.type === "hidden") {
		return false;
	}
	const rect = element.getBoundingClientRect();
	if (rect.width < 80 || rect.height < 16) {
		return false;
	}
	const style = window.getComputedStyle(element);
	return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
}

function findSearchInput(): HTMLInputElement | null {
	for (const selector of SEARCH_INPUT_SELECTORS) {
		const candidates = document.querySelectorAll(selector);
		for (const candidate of candidates) {
			if (isUsableSearchInput(candidate)) {
				return candidate;
			}
		}
	}
	return null;
}

function setReactInputValue(input: HTMLInputElement, query: string): void {
	input.focus();

	// Use the native prototype setter so React's controlled input tracker detects the update.
	const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
	const tracker = (
		input as HTMLInputElement & { _valueTracker?: { setValue: (value: string) => void } }
	)._valueTracker;
	if (tracker) {
		tracker.setValue(input.value === query ? "" : input.value);
	}
	if (descriptor?.set) {
		descriptor.set.call(input, query);
	} else {
		input.value = query;
	}

	input.dispatchEvent(new Event("input", { bubbles: true }));
	input.dispatchEvent(new Event("change", { bubbles: true }));

	const enterInit: KeyboardEventInit = {
		key: "Enter",
		code: "Enter",
		keyCode: 13,
		which: 13,
		bubbles: true,
		cancelable: true,
	};
	input.dispatchEvent(new KeyboardEvent("keydown", enterInit));
	input.dispatchEvent(new KeyboardEvent("keyup", enterInit));
}

export default defineContentScript({
	matches: ["*://*.1mg.com/labs/*", "*://*.orangehealth.in/*"],
	runAt: "document_idle",
	main() {
		const query = extractHashQuery(window.location.hash);
		if (!query) {
			return;
		}

		// Remove the handoff hash right away so reloads and back-navigation stay clean.
		try {
			history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
		} catch {
			// Ignore history errors in restricted frames.
		}

		let settled = false;
		let observer: MutationObserver | null = null;
		let intervalId: ReturnType<typeof setInterval> | null = null;
		let timeoutId: ReturnType<typeof setTimeout> | null = null;

		const cleanup = (): void => {
			if (observer) {
				observer.disconnect();
				observer = null;
			}
			if (intervalId !== null) {
				clearInterval(intervalId);
				intervalId = null;
			}
			if (timeoutId !== null) {
				clearTimeout(timeoutId);
				timeoutId = null;
			}
			window.removeEventListener("pagehide", cleanup);
		};

		const tryAutofill = (): boolean => {
			if (settled) {
				return true;
			}
			const input = findSearchInput();
			if (!input) {
				return false;
			}
			settled = true;
			cleanup();
			setReactInputValue(input, query);
			return true;
		};

		if (tryAutofill()) {
			return;
		}

		if (document.documentElement) {
			observer = new MutationObserver(() => {
				tryAutofill();
			});
			observer.observe(document.documentElement, { childList: true, subtree: true });
		}
		intervalId = setInterval(() => {
			tryAutofill();
		}, POLL_INTERVAL_MS);
		timeoutId = setTimeout(cleanup, MAX_WAIT_MS);
		window.addEventListener("pagehide", cleanup);
	},
});
