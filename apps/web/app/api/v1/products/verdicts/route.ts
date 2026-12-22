import { BatchVerdictsQuerySchema, BatchVerdictsResponseSchema } from "@daam/contracts";
import { NextResponse } from "next/server";
import { isRateLimited } from "@/src/api/rateLimiter";
import { getMiniVerdicts } from "@/src/db/queries";
import { logger } from "@/src/logger";

const CACHE_CONTROL = "public, max-age=30, s-maxage=300, stale-while-revalidate=600";
const CLOUDFLARE_CACHE_CONTROL = "max-age=300, stale-while-revalidate=600";

export async function GET(request: Request): Promise<Response> {
	if (
		isRateLimited(request, {
			scope: "verdicts",
			maxRequests: 180,
			maxIpRequests: 900,
		})
	) {
		return NextResponse.json(
			{ error: "Too many verdict requests." },
			{ status: 429, headers: { "Cache-Control": "no-store" } },
		);
	}

	const { searchParams } = new URL(request.url);
	const rawLocationKey = searchParams.get("locationKey");
	const parsed = BatchVerdictsQuerySchema.safeParse({
		platform: searchParams.get("platform"),
		ids: searchParams.get("ids"),
		...(rawLocationKey !== null ? { locationKey: rawLocationKey } : {}),
	});

	if (!parsed.success) {
		return NextResponse.json(
			{ error: "Invalid verdicts query parameters." },
			{ status: 400, headers: { "Cache-Control": "no-store" } },
		);
	}

	try {
		const verdicts = await getMiniVerdicts(
			parsed.data.platform,
			parsed.data.ids,
			parsed.data.locationKey ?? null,
		);
		const body = BatchVerdictsResponseSchema.parse({ verdicts });
		return NextResponse.json(body, {
			headers: {
				"Cache-Control": CACHE_CONTROL,
				"Cloudflare-CDN-Cache-Control": CLOUDFLARE_CACHE_CONTROL,
			},
		});
	} catch {
		logger.dbConnectionFailed();
		return NextResponse.json(
			{ error: "Unable to fetch product verdicts." },
			{ status: 500, headers: { "Cache-Control": "no-store" } },
		);
	}
}
