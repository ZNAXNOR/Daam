import { createHash } from "node:crypto";
import { BUNDLED_SITE_REGISTRY } from "@daam/site-configs";
import { NextResponse } from "next/server";

const REGISTRY_CACHE_CONTROL = "public, max-age=300, stale-while-revalidate=3600";
const REGISTRY_BODY = JSON.stringify(BUNDLED_SITE_REGISTRY);
const REGISTRY_ETAG = `"${createHash("sha256").update(REGISTRY_BODY, "utf8").digest("hex")}"`;

function matchesIfNoneMatch(headerValue: string | null, etag: string): boolean {
	if (!headerValue) {
		return false;
	}
	return headerValue
		.split(",")
		.map((part) => part.trim())
		.some((candidate) => candidate === "*" || candidate === etag || candidate === `W/${etag}`);
}

export async function GET(request: Request): Promise<Response> {
	const baseUrlOverride = process.env.SITE_CONFIG_BASE_URL?.trim().replace(/\/$/, "");
	const headers: Record<string, string> = {
		"Content-Type": "application/json; charset=utf-8",
		ETag: REGISTRY_ETAG,
		"Cache-Control": REGISTRY_CACHE_CONTROL,
	};
	if (baseUrlOverride) {
		headers["X-Site-Config-Base-Url"] = baseUrlOverride;
	}

	if (matchesIfNoneMatch(request.headers.get("if-none-match"), REGISTRY_ETAG)) {
		return new Response(null, { status: 304, headers });
	}

	return new NextResponse(REGISTRY_BODY, { status: 200, headers });
}
