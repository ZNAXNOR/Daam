import { createHash } from "node:crypto";
import { INSTALL_ID_HEADER } from "@daam/contracts";

function extractClientIp(request: Request): string {
	const cfIp = request.headers.get("cf-connecting-ip")?.trim();
	if (cfIp) return cfIp;

	const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
	if (forwarded) return forwarded;

	const realIp = request.headers.get("x-real-ip")?.trim();
	if (realIp) return realIp;

	return "anonymous";
}

/**
 * Derives a privacy-safe daily-salted SHA-256 reporter hash without storing raw IPs or install IDs.
 */
export function deriveReporterHash(request: Request, now: Date = new Date()): string {
	const installId = request.headers.get(INSTALL_ID_HEADER)?.trim();
	const subject = installId || extractClientIp(request);
	const daySalt = now.toISOString().slice(0, 10);
	return createHash("sha256").update(`${daySalt}:${subject}`).digest("hex");
}
