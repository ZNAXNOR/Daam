export function formatINR(num: number): string {
	return "₹" + Number(num || 0).toLocaleString("en-IN");
}

/**
 * Display-only sanitizer for noisy scraped retailer/pharma product titles.
 * Never mutates persisted DB values or product IDs.
 */
export function cleanDisplayTitle(raw: string): string {
	const original = String(raw ?? "").trim();
	if (!original) return "";

	let cleaned = original
		// Remove scraped price/action metadata suffixes and anything after them.
		.replace(/\s*(?:Discounted\s+Price:|Original\s+Price:|Discount\s+Percentage:|Add\s+to\s+cart\b).*$/i, "")
		.replace(/\s*(?:\bMRP\b(?:\s*[:₹-]|\s+\d|\s*$)).*$/i, "")
		// Trim ratings concatenated directly after words/parens (e.g. "Tablet4.5★", "500mg4.3(120)").
		.replace(/([a-zA-Z\)])\d\.\d\s*(?:★|⭐|\*|out\s+of\s+5|\(\d[\d,]*\)|ratings?\b|reviews?\b).*$/i, "$1")
		// Insert a space before jammed pack suffixes like "strip of", "bottle of", "pack of", "jar of".
		.replace(
			/([a-zA-Z0-9\)])((?:bottle|strip|pack|jar|box|tube|vial|sachet|bag|pouch)\s+of\b)/gi,
			"$1 $2",
		)
		.replace(/\s+/g, " ")
		.replace(/[\s|·,:;\-–—]+$/g, "")
		.trim();

	return cleaned || original;
}

export function normaliseSearchText(s: string | null | undefined): string {
	return String(s || "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/(\d)\s*kg\b/g, "$1 kg")
		.replace(/[^a-z0-9₹.]+/g, " ")
		.trim();
}

export async function copyToClipboardSafe(text: string): Promise<boolean> {
	if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			// Fall through to execCommand fallback for non-HTTPS or restricted contexts.
		}
	}
	if (typeof document === "undefined") return false;
	const field = document.createElement("textarea");
	field.value = text;
	field.style.position = "fixed";
	field.style.opacity = "0";
	document.body.appendChild(field);
	field.select();
	try {
		return document.execCommand("copy");
	} catch {
		return false;
	} finally {
		document.body.removeChild(field);
	}
}
