'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  buildProductFromDetail,
  getOfferMeta,
  getProductDetailFromApi,
  retailersConfig,
  type ApiProductDetailResponse,
  type Product,
  type StoreOffer,
} from '@/lib/api';
import { formatINR, getProductStorePrice } from '@/lib/format';
import { useDaam } from '@/context/DaamContext';
import { ProductComparisonCard } from './ProductComparisonCard';

interface StandaloneProductViewProps {
  initialProduct: Product;
  initialDetail?: ApiProductDetailResponse | null;
}

function buildAllOffers(product: Product): StoreOffer[] {
  const knownKeys = new Set(retailersConfig.map((r) => r.key));
  const storeConfigs = [
    ...retailersConfig,
    ...Object.keys(product.storePriceMap)
      .filter((k) => !knownKeys.has(k))
      .map((k) => ({
        key: k,
        group: 'E-commerce' as const,
        deliveryCharge: 0,
        searchUrl: `https://www.google.com/search?q=${encodeURIComponent(k + ' ')}`,
        defaultEta: '2 days',
        defaultLastUpdated: 'Updated recently',
        sqliteMarketplace: k,
      })),
  ];

  return storeConfigs
    .filter((store) => getProductStorePrice(product, store) !== null)
    .map((store) => {
      const price = getProductStorePrice(product, store) ?? 0;
      const meta = getOfferMeta(product, store);
      return {
        ...store,
        ...meta,
        price,
        formattedPrice: formatINR(price),
      };
    });
}

export function StandaloneProductView({
  initialProduct,
  initialDetail = null,
}: StandaloneProductViewProps) {
  const { connectedSources } = useDaam();
  const [product, setProduct] = useState<Product>(initialProduct);
  const [detail, setDetail] = useState<ApiProductDetailResponse | null>(initialDetail);
  const [isLoadingOffers, setIsLoadingOffers] = useState(false);
  const [offersError, setOffersError] = useState<string | null>(null);

  const loadOffers = useCallback(async () => {
    setIsLoadingOffers(true);
    setOffersError(null);
    try {
      const freshDetail = await getProductDetailFromApi(
        initialProduct.canonicalId || initialProduct.id,
      );
      if (!freshDetail) {
        setOffersError('Could not load latest store offers.');
      } else {
        setDetail(freshDetail);
        setProduct(buildProductFromDetail(freshDetail));
      }
    } catch {
      setOffersError('Unable to refresh store offers right now.');
    } finally {
      setIsLoadingOffers(false);
    }
  }, [initialProduct.canonicalId, initialProduct.id]);

  useEffect(() => {
    setProduct(initialProduct);
    setDetail(initialDetail);
  }, [initialDetail, initialProduct]);

  const allOffers = buildAllOffers(product);
  const filteredOffers = allOffers.filter((offer) => connectedSources[offer.key] !== false);
  const offers = filteredOffers.length > 0 ? filteredOffers : allOffers;

  return (
    <main className="flex-1 w-full min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[980px]">
        <ProductComparisonCard
          product={product}
          offers={offers}
          initialDetail={detail}
          isLoadingOffers={isLoadingOffers}
          offersError={offersError}
          onRetryOffers={() => void loadOffers()}
          standalone
        />
      </div>
    </main>
  );
}
