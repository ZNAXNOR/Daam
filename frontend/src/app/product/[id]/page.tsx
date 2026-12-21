import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProductById, productsData } from '@/lib/api';
import { StandaloneProductView } from '@/components/StandaloneProductView';

interface ProductRouteProps {
  params: Promise<{ id: string }>;
}

export function generateStaticParams() {
  return productsData.map((product) => ({ id: product.id }));
}

export async function generateMetadata({ params }: ProductRouteProps): Promise<Metadata> {
  const { id } = await params;
  const product = await getProductById(id);
  if (!product) {
    return { title: 'Product Not Found — Daam' };
  }
  return {
    title: `${product.name} (${product.variant}) — Daam`,
    description: `Compare live prices, delivery ETAs, and price history for ${product.name} across Indian stores on Daam.`,
  };
}

export default async function ProductDetailPage({ params }: ProductRouteProps) {
  const { id } = await params;
  const product = await getProductById(id);
  if (!product) notFound();

  return <StandaloneProductView initialProduct={product} />;
}

