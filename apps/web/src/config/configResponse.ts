import { createHash } from "node:crypto";

const CACHE_CONTROL = "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";

export function configResponse(
	request: Request,
	config: object,
	version: string,
): Response {
	const body = JSON.stringify(config);
	const etag = `"${createHash("sha256").update(body).digest("hex")}"`;
	const headers = new Headers({
		"Cache-Control": CACHE_CONTROL,
		"Content-Type": "application/json; charset=utf-8",
		"Access-Control-Allow-Origin": "*",
		"Access-Control-Expose-Headers": "ETag, X-Daam-Config-Version",
		ETag: etag,
		"X-Daam-Config-Version": version,
	});
	const ifNoneMatch = request.headers.get("if-none-match");
	if (
		ifNoneMatch === "*" ||
		ifNoneMatch
			?.split(",")
			.map((candidate) => candidate.trim())
			.some((candidate) => candidate.replace(/^W\//, "") === etag)
	) {
		return new Response(null, { status: 304, headers });
	}
	return new Response(body, { status: 200, headers });
}
