import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  buildProductFromDetail,
  productsData,
  type ApiProductDetailResponse,
} from '@/lib/api';
import { getProductDetail } from '@/lib/server/catalogService';
import { StandaloneProductView } from '@/components/StandaloneProductView';

export const dynamic = 'force-dynamic';

interface ProductRouteProps {
  params: Promise<{ id: string }>;
}

function loadLiveProduct(id: string) {
  const detail = getProductDetail(id) as ApiProductDetailResponse | null;
  if (detail) {
    return { product: buildProductFromDetail(detail), detail };
  }
  const fallback = productsData.find((p) => p.id === id) ?? null;
  return fallback ? { product: fallback, detail: null } : null;
}

export async function generateMetadata({ params }: ProductRouteProps): Promise<Metadata> {
  const { id } = await params;
  const resolved = loadLiveProduct(id);
  if (!resolved) {
    return { title: 'Product Not Found — Daam' };
  }
  return {
    title: `${resolved.product.name} (${resolved.product.variant}) — Daam`,
    description: `Compare live prices, delivery ETAs, and price history for ${resolved.product.name} across Indian stores on Daam.`,
  };
}

export default async function ProductDetailPage({ params }: ProductRouteProps) {
  const { id } = await params;
  const resolved = loadLiveProduct(id);
  if (!resolved) notFound();

  return (
    <StandaloneProductView
      initialProduct={resolved.product}
      initialDetail={resolved.detail}
    />
  );
}
