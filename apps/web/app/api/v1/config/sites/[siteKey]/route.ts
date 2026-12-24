import { BUNDLED_SITE_CONFIGS, BUNDLED_SITE_REGISTRY } from "@daam/site-configs";
import { NextResponse } from "next/server";

const SITE_KEY_PATTERN = /^[a-z0-9_]+$/;
const DEFAULT_CACHE_CONTROL = "public, max-age=300, stale-while-revalidate=3600";
const IMMUTABLE_CACHE_CONTROL = "public, max-age=3600, immutable";

function matchesIfNoneMatch(headerValue: string | null, etag: string): boolean {
	if (!headerValue) {
		return false;
	}
	return headerValue
		.split(",")
		.map((part) => part.trim())
		.some((candidate) => candidate === "*" || candidate === etag || candidate === `W/${etag}`);
}

export async function GET(
	request: Request,
	context: { params: Promise<{ siteKey: string }> },
): Promise<Response> {
	const { siteKey } = await context.params;
	if (!SITE_KEY_PATTERN.test(siteKey)) {
		return NextResponse.json({ error: "Invalid site key." }, { status: 404 });
	}

	const siteConfig = BUNDLED_SITE_CONFIGS[siteKey];
	const registryEntry = BUNDLED_SITE_REGISTRY.sites[siteKey];
	if (!siteConfig || !registryEntry) {
		return NextResponse.json({ error: "Site config not found." }, { status: 404 });
	}

	const etag = `"${registryEntry.sha256}"`;
	const versionParam = new URL(request.url).searchParams.get("v");
	const cacheControl =
		versionParam === registryEntry.sha256
			? IMMUTABLE_CACHE_CONTROL
			: DEFAULT_CACHE_CONTROL;

	const headers: Record<string, string> = {
		"Content-Type": "application/json; charset=utf-8",
		ETag: etag,
		"Cache-Control": cacheControl,
	};

	if (matchesIfNoneMatch(request.headers.get("if-none-match"), etag)) {
		return new Response(null, { status: 304, headers });
	}

	return NextResponse.json(siteConfig, { status: 200, headers });
}
