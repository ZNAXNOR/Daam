import { redirect } from "next/navigation";
import { count, countDistinct } from "drizzle-orm";
import { db } from "@/src/db";
import { searchCatalogProducts } from "@/src/db/queries";
import { priceHistory, products } from "@/src/db/schema";
import { getCurrentUser } from "@/src/lib/auth/server";
import { OpenDataView } from "@/src/components/data/OpenDataView";

export const dynamic = "force-dynamic";

const SAMPLE_LIMIT = 10;

export default async function DataPage() {
	const user = await getCurrentUser();
	if (!user) {
		redirect("/auth/sign-in?callbackUrl=/data");
	}

	const [productCounts, snapshotCounts, marketplaceCounts, recentProducts] =
		await Promise.all([
			db.select({ count: count() }).from(products),
			db.select({ count: count() }).from(priceHistory),
			db.select({ count: countDistinct(products.platformId) }).from(products),
			searchCatalogProducts(),
		]);

	const stats = {
		totalProducts: productCounts[0]?.count ?? 0,
		totalSnapshots: snapshotCounts[0]?.count ?? 0,
		activeMarketplaces: marketplaceCounts[0]?.count ?? 0,
	};

	const sampleRows = recentProducts.slice(0, SAMPLE_LIMIT);

	return <OpenDataView stats={stats} sampleRows={sampleRows} />;
}
