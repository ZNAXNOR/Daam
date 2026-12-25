'use client';

import { useMemo } from 'react';
import { productsData } from '@/lib/api';
import { useDaam } from '@/context/DaamContext';
import { ProductArtwork } from '@/components/ProductArtwork';

/**
 * Saved / wishlisted products grid inside the Profile view.
 */
export function WishlistBlock() {
  const { wishlist, toggleWishlist, openProductModal } = useDaam();

  const savedProducts = useMemo(
    () => productsData.filter((p) => wishlist.has(p.id)),
    [wishlist],
  );

  return (
    <div className="liquid-glass rounded-[28px] p-6">
      <div className="flex items-center justify-between pb-4 mb-4 border-b hairline-border">
        <div>
          <h3 className="text-[17px] font-bold ink-primary">Wishlisted Products</h3>
          <p className="text-[13px] ink-secondary font-normal mt-0.5">
            Saved products for quick comparison and cart access.
          </p>
        </div>
        <span
          id="profile-saved-count-pill"
          className="btn-light-pill px-3.5 py-1.5 text-[12px] font-medium pointer-events-none"
        >
          {wishlist.size} saved
        </span>
      </div>

      <div id="profile-saved-grid">
        {savedProducts.length === 0 ? (
          <div className="py-8 text-center ink-secondary text-[13.5px]">
            No wishlisted products yet. Tap the heart icon on any product card to save it here.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {savedProducts.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-[20px] subtle-glass flex items-center justify-between gap-3"
              >
                <div
                  onClick={(e) => openProductModal(p.id, e.currentTarget)}
                  className="flex items-center gap-3 min-w-0 cursor-pointer"
                >
                  <div className="w-14 h-14 rounded-[14px] liquid-glass flex items-center justify-center shrink-0 overflow-hidden p-1">
                    <ProductArtwork product={p} className="w-11 h-11" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold ink-primary truncate">{p.name}</div>
                    <div className="text-[12px] ink-secondary truncate">{p.variant}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleWishlist(p.id)}
                  className="btn-light-pill w-8 h-8 !p-0"
                  aria-label="Remove saved product"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
