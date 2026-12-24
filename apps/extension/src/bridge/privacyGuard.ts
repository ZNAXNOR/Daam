export const GLOBAL_PRIVATE_PATH_PATTERNS: RegExp[] = [
	/(?:^|\/)(cart|viewcart|checkout|gp\/cart|gp\/buy|your-orders|my-?orders?|orders?|order-history|account|my-?account|profile|signin|sign-in|login|logout|auth|otp|wallet|pay|payments?|billing|address(?:es)?|prescriptions?|my-?prescriptions?|rx-?upload|upload|reports?|lab-?reports?|my-?reports?|patients?|consult|consultation|doctors?|health-?records?|family|members?|appointments?|medical-?history|diagnostics-?orders?|bookings?)(?:\/|$)/i,
];

export function isPrivatePath(urlOrPath: string): boolean {
	if (!urlOrPath) {
		return false;
	}
	let pathname: string;
	try {
		pathname = new URL(urlOrPath, "https://daam.invalid").pathname;
	} catch {
		pathname = urlOrPath.split(/[?#]/)[0] ?? "";
	}
	return GLOBAL_PRIVATE_PATH_PATTERNS.some((pattern) => pattern.test(pathname));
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
