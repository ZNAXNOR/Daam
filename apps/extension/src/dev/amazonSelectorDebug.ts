const PRODUCT_LINK_SELECTOR = 'a[href*="/dp/"], a[href*="/gp/product/"]';
const PRODUCT_PATH_PATTERN = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?]|$)/i;
const attachedHandlers = new WeakSet<Element>();
let outlinedElements = new Set<HTMLElement>();
let redOutlinedElements = new Set<HTMLElement>();

function readAsins(element: Element): Set<string> {
	const asins = new Set<string>();
	for (const candidate of element.querySelectorAll<HTMLAnchorElement>(PRODUCT_LINK_SELECTOR)) {
		const asin = candidate.href.match(PRODUCT_PATH_PATTERN)?.[1]?.toUpperCase();
		if (asin) {
			asins.add(asin);
		}
	}
	const ownAsin = element.getAttribute("data-asin")?.trim().toUpperCase();
	if (ownAsin && /^[A-Z0-9]{10}$/.test(ownAsin)) {
		asins.add(ownAsin);
	}
	return asins;
}

function findProductContainer(link: HTMLAnchorElement): HTMLElement | null {
	const asin = link.href.match(PRODUCT_PATH_PATTERN)?.[1]?.toUpperCase();
	if (!asin) {
		return null;
	}
	let ancestor = link.parentElement;
	for (let depth = 1; ancestor && depth <= 5; depth += 1, ancestor = ancestor.parentElement) {
		if (depth < 2) {
			continue;
		}
		const asins = readAsins(ancestor);
		if (asins.size === 1 && asins.has(asin)) {
			return ancestor;
		}
	}
	return null;
}

function sanitizeSnippet(element: HTMLElement): string {
	const clone = element.cloneNode(true) as HTMLElement;
	clone.querySelectorAll("svg, script, style").forEach((node) => node.remove());
	for (const node of [clone, ...clone.querySelectorAll("*")]) {
		for (const attribute of [...node.attributes]) {
			if (
				attribute.name !== "id" &&
				attribute.name !== "class" &&
				attribute.name !== "href" &&
				attribute.name !== "aria-label" &&
				!attribute.name.startsWith("data-")
			) {
				node.removeAttribute(attribute.name);
			}
		}
	}
	return clone.outerHTML;
}

function attachCopyHandler(element: HTMLElement): void {
	if (attachedHandlers.has(element)) {
		return;
	}
	attachedHandlers.add(element);
	element.addEventListener("click", (event: MouseEvent) => {
		if (!event.altKey || !redOutlinedElements.has(element)) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		if (!navigator.clipboard) {
			console.error("[Daam selector debug] Clipboard access is unavailable.");
			return;
		}
		void navigator.clipboard
			.writeText(sanitizeSnippet(element))
			.then(() => console.info("[Daam selector debug] Copied sanitized product markup."))
			.catch((error: unknown) =>
				console.error("[Daam selector debug] Clipboard copy failed.", error),
			);
	});
}

export function clearAmazonSelectorDebug(documentRoot: Document): void {
	for (const element of outlinedElements) {
		element.style.removeProperty("outline");
		element.style.removeProperty("cursor");
	}
	outlinedElements = new Set<HTMLElement>();
	redOutlinedElements = new Set<HTMLElement>();
	void documentRoot;
}

export function updateAmazonSelectorDebug(
	documentRoot: Document,
	extractedCards: readonly Element[],
	failedCards: readonly Element[],
	capturedAsins: ReadonlySet<string>,
): void {
	if (typeof document !== "undefined" && document.hidden) {
		return;
	}
	for (const element of outlinedElements) {
		element.style.removeProperty("outline");
		element.style.removeProperty("cursor");
	}
	outlinedElements = new Set<HTMLElement>();
	redOutlinedElements = new Set<HTMLElement>();

	for (const card of extractedCards) {
		if (card instanceof HTMLElement) {
			card.style.outline = "2px solid #22c55e";
			outlinedElements.add(card);
		}
	}

	for (const card of failedCards) {
		if (card instanceof HTMLElement && !outlinedElements.has(card)) {
			card.style.outline = "2px dashed #dc2626";
			card.style.cursor = "copy";
			outlinedElements.add(card);
			redOutlinedElements.add(card);
			attachCopyHandler(card);
		}
	}

	for (const link of documentRoot.querySelectorAll<HTMLAnchorElement>(PRODUCT_LINK_SELECTOR)) {
		const asin = link.href.match(PRODUCT_PATH_PATTERN)?.[1]?.toUpperCase();
		if (!asin || capturedAsins.has(asin)) {
			continue;
		}
		const container = findProductContainer(link);
		if (!container || outlinedElements.has(container)) {
			continue;
		}
		container.style.outline = "2px solid #f97316";
		outlinedElements.add(container);
	}
}
