'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useDaam } from '@/context/DaamContext';
import { OriginModal } from './OriginModal';
import { ProductComparisonCard } from '../ProductComparisonCard';

export function ProductModal() {
  const router = useRouter();
  const { productModal, closeProductModal, getAvailableStoreOffers } = useDaam();

  const product = productModal.data;
  const offers = useMemo(() => {
    if (!product) return [];
    return getAvailableStoreOffers(product);
  }, [getAvailableStoreOffers, product]);

  const handleGoToCart = () => {
    closeProductModal();
    router.push('/cart');
  };

  return (
    <OriginModal
      id="product-modal-overlay"
      isOpen={productModal.isOpen && Boolean(product)}
      triggerEl={productModal.triggerEl}
      onClose={closeProductModal}
      overlayClassName="p-4 sm:p-6"
      panelClassName="contents"
    >
      {product && (
        <ProductComparisonCard
          product={product}
          offers={offers}
          onClose={closeProductModal}
          onNavigateToCart={handleGoToCart}
        />
      )}
    </OriginModal>
  );
}
