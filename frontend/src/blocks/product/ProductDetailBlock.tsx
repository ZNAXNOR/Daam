'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  getOfferMeta,
  getProductById,
  retailersConfig,
  type Product,
  type StoreOffer,
} from '@/lib/api';
import { formatINR, getProductStorePrice } from '@/lib/format';
import { useDaam } from '@/context/DaamContext';
import { ProductComparisonCard } from '@/components/ProductComparisonCard';

export interface ProductDetailBlockProps {
  initialProduct: Product;
}

function buildAllOffers(product: Product): StoreOffer[] {
  return retailersConfig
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

/**
 * Standalone `/product/[id]` wrapper block connecting live Daam context to `ProductComparisonCard`.
 */
export function ProductDetailBlock({ initialProduct }: ProductDetailBlockProps) {
  const { connectedSources } = useDaam();
  const [product, setProduct] = useState<Product>(initialProduct);
  const [isLoadingOffers, setIsLoadingOffers] = useState(false);
  const [offersError, setOffersError] = useState<string | null>(null);

  const loadOffers = useCallback(async () => {
    setIsLoadingOffers(true);
    setOffersError(null);
    try {
      const fresh = await getProductById(initialProduct.id);
      if (!fresh) {
        setOffersError('Could not load latest store offers.');
      } else {
        setProduct(fresh);
      }
    } catch {
      setOffersError('Unable to refresh store offers right now.');
    } finally {
      setIsLoadingOffers(false);
    }
  }, [initialProduct.id]);

  useEffect(() => {
    setProduct(initialProduct);
  }, [initialProduct]);

  const offers = buildAllOffers(product).filter(
    (offer) => connectedSources[offer.key] !== false,
  );

  return (
    <main className="flex-1 w-full min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[980px]">
        <ProductComparisonCard
          product={product}
          offers={offers}
          isLoadingOffers={isLoadingOffers}
          offersError={offersError}
          onRetryOffers={() => void loadOffers()}
          standalone
        />
      </div>
    </main>
  );
}
