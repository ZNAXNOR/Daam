import { NextResponse } from "next/server";
import { getCatalogProductDetail } from "@/src/db/queries";
import { logger } from "@/src/logger";

export const dynamic = "force-dynamic";

interface RouteContext {
	params: Promise<{ asinOrId: string }>;
}

export async function GET(
	_request: Request,
	context: RouteContext,
): Promise<Response> {
	const { asinOrId } = await context.params;

	try {
		const detail = await getCatalogProductDetail(asinOrId);
		if (!detail) {
			return NextResponse.json(
				{ error: "Product not found.", asinOrId },
				{ status: 404, headers: { "Cache-Control": "no-store" } },
			);
		}

		return NextResponse.json(detail, {
			headers: {
				"Cache-Control": "no-store",
			},
		});
	} catch {
		logger.dbConnectionFailed();
		return NextResponse.json(
			{ error: "Unable to fetch catalog product detail." },
			{ status: 500, headers: { "Cache-Control": "no-store" } },
		);
	}
}
