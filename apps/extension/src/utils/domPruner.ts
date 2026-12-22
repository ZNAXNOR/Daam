export const DEFAULT_PII_BLOCKLIST_SELECTORS: readonly string[] = [
	"#navbar",
	"#navbar-main",
	"#nav-belt",
	"#nav-main",
	"#nav-tools",
	"#nav-global-location-popover-link",
	"#contextualIngressPt",
	"#contextualIngressPtLabel",
	"#nav-link-accountList",
	"#navFooter",
	"#rhf",
	"#mir-layout-DELIVERY_BLOCK",
	"#deliveryBlockMessage",
	"input[type='hidden']",
	"input[type='password']",
	"script",
	"style",
	"svg",
	"noscript",
	"iframe",
	"link",
	".daam-mini-badge",
	"[data-daam-ui='true']",
];

const SAFE_ATTRIBUTES = new Set([
	"id",
	"class",
	"href",
	"src",
	"alt",
	"title",
	"aria-label",
	"aria-hidden",
	"data-asin",
	"data-testid",
	"data-cy",
	"data-component-type",
	"data-a-color",
	"data-a-strike",
	"data-hook",
	"data-merchant-id",
]);
const DEFAULT_MAX_BYTES = 150 * 1024;
const MAX_MISSED_CARDS = 5;
const AMAZON_PRODUCT_PATH = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i;
const REDACTION_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
	[/\bdata:[^\s<>"']+/gi, "[REDACTED]"],
	[/(?:\?|&)[^=\s<>"'&#]+=[^&\s<>"'#]*/gi, "[REDACTED]"],
	[
		/\b(?:qid|tag|ref|token|access_token|auth|signature|sig|k|keywords|searchTerm|x-amz-[\w-]+)=[^\s&<>"']*/gi,
		"[REDACTED]",
	],
	[/\b(?:hello|hi)\s*,?\s+[^.!?\n,]{1,60}/gi, "[REDACTED]"],
	[/\bdeliver(?:y)?\s+to\b[^.!?\n]{0,120}/gi, "[REDACTED]"],
	[
		/\b(?:address|deliver(?:y)?|location|pincode|pin\s*code)\b[^0-9\n]{0,80}\b\d{6}\b/gi,
		"[REDACTED]",
	],
	[/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED]"],
	[
		/(?<!\d)(?:\+?91[\s.-]?)?(?:[6-9]\d{2}[\s.-]?\d{3}[\s.-]?\d{4}|[6-9]\d{4}[\s.-]?\d{5})(?!\d)/g,
		"[REDACTED]",
	],
];

export interface ScopedDomCapture {
	domPrunedHtml: string;
	missedCardsHtml: string;
	truncated: boolean;
}

export interface CaptureScopedDomHtmlOptions {
	scopeSelectors: readonly string[];
	missedCardElements?: readonly Element[];
	piiExcludeSelectors?: readonly string[];
	maxBytes?: number;
	root?: ParentNode;
}

export function sanitizeTextForSnapshot(value: string, maxLength = 120): string {
	let sanitized = value;
	for (const [pattern, replacement] of REDACTION_PATTERNS) {
		sanitized = sanitized.replace(pattern, replacement);
	}
	sanitized = sanitized.replace(/https?:\/\/[^\s<>"']+/gi, (candidate) => {
		const trailingPunctuation = candidate.match(/[),.;!?]+$/)?.[0] ?? "";
		const url = candidate.slice(0, candidate.length - trailingPunctuation.length);
		return `${sanitizeUrlForSnapshot(url)}${trailingPunctuation}`;
	});
	return sanitized.length > maxLength ? `${sanitized.slice(0, maxLength)}…` : sanitized;
}

export function sanitizeUrlForSnapshot(value: string): string {
	if (!value || /^data:/i.test(value)) {
		return "";
	}
	const isRelative = !/^[a-z][a-z\d+.-]*:/i.test(value) && !value.startsWith("//");
	try {
		const url = new URL(value, "https://snapshot.invalid");
		if (url.protocol !== "http:" && url.protocol !== "https:") {
			return "";
		}
		const productId = url.hostname.match(/(?:^|\.)amazon\.[a-z.]+$/i)
			? url.pathname.match(AMAZON_PRODUCT_PATH)?.[1]
			: null;
		const pathname = productId ? `/dp/${productId.toUpperCase()}` : url.pathname;
		return isRelative ? pathname : `${url.origin}${pathname}`;
	} catch {
		return "";
	}
}

function isBlockedElement(
	element: Element,
	blocklistSelectors: readonly string[],
): boolean {
	return blocklistSelectors.some((selector) => element.matches(selector));
}

function pruneClone(
	element: Element,
	blocklistSelectors: readonly string[],
): Element | null {
	const ownerDocument = element.ownerDocument;
	if (
		element === ownerDocument.documentElement ||
		element === ownerDocument.body ||
		isBlockedElement(element, blocklistSelectors)
	) {
		return null;
	}

	const clone = element.cloneNode(true) as Element;
	for (const node of [clone, ...clone.querySelectorAll("*")]) {
		if (isBlockedElement(node, blocklistSelectors)) {
			node.remove();
			continue;
		}
		for (const attribute of [...node.attributes]) {
			const name = attribute.name.toLowerCase();
			if (!SAFE_ATTRIBUTES.has(name) || /data:image/i.test(attribute.value)) {
				node.removeAttribute(attribute.name);
				continue;
			}
			const value =
				name === "href" || name === "src"
					? sanitizeUrlForSnapshot(attribute.value)
					: sanitizeTextForSnapshot(attribute.value);
			if (value) {
				node.setAttribute(attribute.name, value);
			} else {
				node.removeAttribute(attribute.name);
			}
		}
	}

	const walker = ownerDocument.createTreeWalker(clone, NodeFilter.SHOW_COMMENT);
	const comments: Comment[] = [];
	let currentNode = walker.nextNode();
	while (currentNode) {
		comments.push(currentNode as Comment);
		currentNode = walker.nextNode();
	}
	for (const comment of comments) {
		comment.remove();
	}

	const textWalker = ownerDocument.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
	const textNodes: Text[] = [];
	let textNode = textWalker.nextNode();
	while (textNode) {
		textNodes.push(textNode as Text);
		textNode = textWalker.nextNode();
	}
	const segments: Array<{ node: Text; start: number; end: number; value: string }> = [];
	let combinedText = "";
	for (const node of textNodes) {
		const value = node.nodeValue ?? "";
		if (segments.length > 0) {
			combinedText += " ";
		}
		const start = combinedText.length;
		combinedText += value;
		segments.push({ node, start, end: combinedText.length, value });
	}
	const redactions: Array<{ start: number; end: number }> = [];
	const textPatterns = [
		...REDACTION_PATTERNS.map(([pattern]) => pattern),
		/https?:\/\/[^\s<>"']+/gi,
	];
	for (const pattern of textPatterns) {
		const matcher = new RegExp(pattern.source, pattern.flags);
		let match = matcher.exec(combinedText);
		while (match) {
			redactions.push({ start: match.index, end: match.index + match[0].length });
			match = matcher.exec(combinedText);
		}
	}
	redactions.sort((left, right) => left.start - right.start || left.end - right.end);
	const mergedRedactions: Array<{ start: number; end: number }> = [];
	for (const redaction of redactions) {
		const previous = mergedRedactions[mergedRedactions.length - 1];
		if (previous && redaction.start <= previous.end) {
			previous.end = Math.max(previous.end, redaction.end);
		} else {
			mergedRedactions.push({ ...redaction });
		}
	}
	let redactionIndex = 0;
	for (const segment of segments) {
		let cursor = 0;
		let sanitized = "";
		while (redactionIndex < mergedRedactions.length) {
			const nextRedaction = mergedRedactions[redactionIndex];
			if (!nextRedaction || nextRedaction.end > segment.start) {
				break;
			}
			redactionIndex += 1;
		}
		let currentRedaction = mergedRedactions[redactionIndex];
		while (currentRedaction && currentRedaction.start < segment.end) {
			const start = Math.max(currentRedaction.start, segment.start) - segment.start;
			const end = Math.min(currentRedaction.end, segment.end) - segment.start;
			if (start > cursor) {
				sanitized += segment.value.slice(cursor, start);
			}
			if (currentRedaction.start >= segment.start) {
				sanitized += "[REDACTED]";
			}
			cursor = Math.max(cursor, end);
			if (currentRedaction.end <= segment.end) {
				redactionIndex += 1;
				currentRedaction = mergedRedactions[redactionIndex];
			} else {
				break;
			}
		}
		sanitized += segment.value.slice(cursor);
		segment.node.nodeValue = sanitizeTextForSnapshot(sanitized);
	}
	return clone;
}

function appendAtElementBoundaries(
	element: Element,
	remainingBytes: number,
	blocklistSelectors: readonly string[],
): { html: string[]; bytes: number; truncated: boolean } {
	const clone = pruneClone(element, blocklistSelectors);
	if (!clone) {
		return { html: [], bytes: 0, truncated: false };
	}
	const html = clone.outerHTML;
	const bytes = new TextEncoder().encode(html).byteLength;
	if (bytes <= remainingBytes) {
		return { html: [html], bytes, truncated: false };
	}

	const fragments: string[] = [];
	let usedBytes = 0;
	let truncated = true;
	for (const child of [...clone.children]) {
		const childResult = appendAtElementBoundaries(
			child,
			remainingBytes - usedBytes,
			blocklistSelectors,
		);
		fragments.push(...childResult.html);
		usedBytes += childResult.bytes;
		truncated ||= childResult.truncated;
	}
	return { html: fragments, bytes: usedBytes, truncated };
}

function uniqueTopLevelElements(elements: readonly Element[]): Element[] {
	const unique = [...new Set(elements)].filter(
		(element) =>
			element !== element.ownerDocument.documentElement &&
			element !== element.ownerDocument.body,
	);
	return unique.filter(
		(element) =>
			!unique.some(
				(other) => other !== element && other.contains(element),
			),
	);
}

export function captureScopedDomHtml({
	scopeSelectors,
	missedCardElements = [],
	piiExcludeSelectors = DEFAULT_PII_BLOCKLIST_SELECTORS,
	maxBytes = DEFAULT_MAX_BYTES,
	root = document,
}: CaptureScopedDomHtmlOptions): ScopedDomCapture {
	if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
		throw new RangeError("maxBytes must be a non-negative safe integer.");
	}

	const uniqueMissedRoots = uniqueTopLevelElements(missedCardElements);
	const missedRoots = uniqueMissedRoots.slice(0, MAX_MISSED_CARDS);
	const missedWasCapped = uniqueMissedRoots.length > MAX_MISSED_CARDS;
	const missedFragments: string[] = [];
	const domFragments: string[] = [];
	let remainingBytes = maxBytes;
	let truncated = missedWasCapped;

	for (const element of missedRoots) {
		const result = appendAtElementBoundaries(element, remainingBytes, piiExcludeSelectors);
		missedFragments.push(...result.html);
		remainingBytes -= result.bytes;
		truncated ||= result.truncated;
	}

	const scopes: Element[] = [];
	for (const selector of scopeSelectors) {
		try {
			scopes.push(...root.querySelectorAll(selector));
		} catch {
			continue;
		}
	}
	for (const element of uniqueTopLevelElements(scopes)) {
		const result = appendAtElementBoundaries(element, remainingBytes, piiExcludeSelectors);
		domFragments.push(...result.html);
		remainingBytes -= result.bytes;
		truncated ||= result.truncated;
	}

	return {
		domPrunedHtml: domFragments.join(""),
		missedCardsHtml: missedFragments.join(""),
		truncated,
	};
}
