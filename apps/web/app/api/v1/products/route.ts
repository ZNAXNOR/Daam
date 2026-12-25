import { NextResponse } from "next/server";
import { searchCatalogProducts } from "@/src/db/queries";
import { logger } from "@/src/logger";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
	const { searchParams } = new URL(request.url);

	try {
		const products = await searchCatalogProducts({
			q: searchParams.get("q"),
			category: searchParams.get("category"),
			asin: searchParams.get("asin"),
			marketplace: searchParams.get("marketplace"),
		});

		return NextResponse.json(
			{
				count: products.length,
				products,
			},
			{
				headers: {
					"Cache-Control": "no-store",
				},
			},
		);
	} catch {
		logger.dbConnectionFailed();
		return NextResponse.json(
			{ error: "Unable to query catalog products." },
			{ status: 500, headers: { "Cache-Control": "no-store" } },
		);
	}
}
