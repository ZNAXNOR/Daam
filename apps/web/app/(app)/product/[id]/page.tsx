import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCatalogProductDetail } from "@/src/db/queries";
import { ProductDetailView } from "@/src/components/product/ProductDetailView";

export const dynamic = "force-dynamic";

interface ProductRouteProps {
	params: Promise<{ id: string }>;
}

const getCachedProductDetail = cache(async (id: string) => {
	return getCatalogProductDetail(id);
});

function safeDecodeParam(raw: string): string | null {
	try {
		return decodeURIComponent(raw);
	} catch {
		return null;
	}
}

export async function generateMetadata({ params }: ProductRouteProps): Promise<Metadata> {
	const { id } = await params;
	const decoded = safeDecodeParam(id);
	if (!decoded) {
		return { title: "Product Not Found — Daam" };
	}

	const detail = await getCachedProductDetail(decoded);
	if (!detail) {
		return { title: "Product Not Found — Daam" };
	}

	return {
		title: `${detail.product.title} — Daam`,
		description: `Track live price history and store comparisons for ${detail.product.title} on ${detail.product.marketplace}.`,
	};
}

export default async function ProductDetailPage({ params }: ProductRouteProps) {
	const { id } = await params;
	const decoded = safeDecodeParam(id);
	if (!decoded) {
		notFound();
	}

	const detail = await getCachedProductDetail(decoded);
	if (!detail) {
		notFound();
	}

	return <ProductDetailView detail={detail} />;
}
