import { count } from "drizzle-orm";
import type { StatsResponse } from "@daam/contracts";
import { db } from "@/src/db";
import { priceHistory, products } from "@/src/db/schema";
import { logger } from "@/src/logger";

const CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=120";

export async function GET(): Promise<Response> {
	try {
		const [productCounts, snapshotCounts] = await Promise.all([
			db.select({ count: count() }).from(products),
			db.select({ count: count() }).from(priceHistory),
		]);
		const productCount = productCounts[0];
		const snapshotCount = snapshotCounts[0];
		if (!productCount || !snapshotCount) {
			throw new Error("Stats count query returned no result.");
		}

		const stats: StatsResponse = {
			totalProducts: productCount.count,
			totalSnapshots: snapshotCount.count,
		};
		return Response.json(stats, {
			headers: { "Cache-Control": CACHE_CONTROL },
		});
	} catch {
		logger.dbConnectionFailed();
		return Response.json({ error: "Unable to fetch global stats." }, { status: 500 });
	}
}
