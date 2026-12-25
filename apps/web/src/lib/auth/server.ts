import { cache } from "react";
import { createNeonAuth } from "@neondatabase/auth/next/server";

type NeonAuthInstance = ReturnType<typeof createNeonAuth>;

let cachedAuth: NeonAuthInstance | null = null;

export function isNeonAuthConfigured(): boolean {
	return Boolean(
		process.env.NEON_AUTH_BASE_URL?.trim() &&
			process.env.NEON_AUTH_COOKIE_SECRET?.trim(),
	);
}

/**
 * Lazily initializes Neon Auth so Next.js build-time evaluation never crashes
 * when NEON_AUTH_BASE_URL / NEON_AUTH_COOKIE_SECRET are absent in CI.
 */
export function getNeonAuth(): NeonAuthInstance {
	if (cachedAuth) return cachedAuth;

	const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
	const secret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();

	if (!baseUrl || !secret) {
		throw new Error(
			"NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET must be configured at runtime.",
		);
	}

	cachedAuth = createNeonAuth({
		baseUrl,
		cookies: { secret },
	});

	return cachedAuth;
}

/**
 * Per-request cached session lookup for Server Components.
 * Returns null if unauthenticated or if Neon Auth is not configured.
 */
export const getCurrentUser = cache(async () => {
	if (!isNeonAuthConfigured()) return null;

	try {
		const { data } = await getNeonAuth().getSession();
		return data?.user ?? null;
	} catch {
		return null;
	}
});
