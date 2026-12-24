export const GLOBAL_PRIVATE_PATH_PATTERNS: RegExp[] = [
	/\/(cart|checkout|payment|pay|orders?|my-?orders?|account|profile|address|addresses|prescriptions?|reports?|patients?|bookings?|wallet|login|signin|auth|otp|consult|consultation|doctors?|health-?records?|lab-?reports?|my-?reports?|upload|rx-?upload|family|members?|appointments?|medical-?history|diagnostics-?orders?)\b/i,
];

export function isPrivatePath(urlOrPath: string): boolean {
	if (!urlOrPath) {
		return false;
	}
	let pathname = urlOrPath;
	try {
		const base = typeof location !== "undefined" ? location.origin : "https://example.invalid";
		pathname = new URL(urlOrPath, base).pathname;
	} catch {
		pathname = urlOrPath;
	}
	return GLOBAL_PRIVATE_PATH_PATTERNS.some(
		(pattern) => pattern.test(pathname) || pattern.test(urlOrPath),
	);
}

export function isAllowedCatalogUrl(urlString: string, allowPatterns: RegExp[]): boolean {
	if (!urlString || allowPatterns.length === 0) {
		return false;
	}
	if (isPrivatePath(urlString)) {
		return false;
	}
	return allowPatterns.some((pattern) => pattern.test(urlString));
}
