export function formatINR(num: number): string {
	return "₹" + Number(num || 0).toLocaleString("en-IN");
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
