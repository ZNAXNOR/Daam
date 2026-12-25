'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  getProductPriceHistory,
  type Product,
  type StoreOffer,
  type TimeframePeriod,
} from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useDaam } from '@/context/DaamContext';
import { ProductArtwork } from './ProductArtwork';
import { PriceHistoryChart } from './PriceHistoryChart';
import { QuantityStepper } from './QuantityStepper';
import { ShareMenu } from './ShareMenu';
import { ProductOffersSkeleton, RetryErrorBanner } from './AsyncStates';

interface ProductComparisonCardProps {
  product: Product;
  offers: StoreOffer[];
  isLoadingOffers?: boolean;
  offersError?: string | null;
  onRetryOffers?: () => void;
  onClose?: () => void;
  onNavigateToCart?: () => void;
  standalone?: boolean;
}

/**
 * Focused 3-column product comparison card reused by both the desktop card-originated
 * modal popup and the mobile-adaptive standalone `/product/[id]` share route.
 */
export function ProductComparisonCard({
  product,
  offers,
  isLoadingOffers = false,
  offersError = null,
  onRetryOffers,
  onClose,
  onNavigateToCart,
  standalone = false,
}: ProductComparisonCardProps) {
  const router = useRouter();
  const {
    cart,
    updateCartQuantity,
    wishlist,
    toggleWishlist,
    openExternalStoreSearch,
    showToast,
  } = useDaam();

  // Keep in-stock offers sorted first by lowest price, out-of-stock muted at the bottom.
  const sortedOffers = useMemo(
    () =>
      [...offers].sort((a, b) => {
        if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
        return a.price - b.price;
      }),
    [offers],
  );

  const [activeStore, setActiveStore] = useState<string>('');
  const [timeframe, setTimeframe] = useState<TimeframePeriod>('1M');

  useEffect(() => {
    setActiveStore(sortedOffers[0]?.key || '');
    setTimeframe('1M');
    // Reset active store and timeframe when switching products.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  const inStockPrices = sortedOffers.filter((o) => o.inStock).map((o) => o.price);
  const allPrices = inStockPrices.length ? inStockPrices : sortedOffers.map((o) => o.price);
  const lowestPrice = allPrices.length ? formatINR(Math.min(...allPrices)) : '—';
  const highestPrice = allPrices.length ? formatINR(Math.max(...allPrices)) : '—';
  const qty = cart[product.id] || 0;
  const liked = wishlist.has(product.id);
  const inStockCount = sortedOffers.filter((o) => o.inStock).length;
  const unifiedLastUpdated = sortedOffers[0]?.lastUpdated;

  const historyPoints = useMemo(
    () =>
      getProductPriceHistory(
        product,
        activeStore,
        timeframe,
        sortedOffers[0]?.price || 1000,
      ),
    [activeStore, product, sortedOffers, timeframe],
  );

  const sharePath = `/product/${encodeURIComponent(product.id)}`;

  const handleGoToCart = () => {
    if (onNavigateToCart) {
      onNavigateToCart();
    } else {
      router.push('/cart');
    }
  };

  return (
    <div
      className={`liquid-glass-strong product-modal-panel relative rounded-[28px] p-6 sm:p-8 ${
        standalone ? 'product-standalone-panel w-full' : 'origin-modal-panel'
      }`}
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="btn-light-pill absolute top-5 right-5 w-9 h-9 !p-0 text-[14px] z-10"
          aria-label="Close product details"
        >
          ✕
        </button>
      )}

      {/* Column 1: Product Artwork (real imageUrl with SVG fallback) */}
      <div className="flex items-center justify-center">
        <div className="w-full h-[184px] lg:h-[210px] rounded-[22px] subtle-glass flex items-center justify-center overflow-hidden p-3">
          <ProductArtwork
            product={product}
            className="w-[144px] h-[144px] lg:w-[156px] lg:h-[156px]"
          />
        </div>
      </div>

      {/* Column 2: Specs, Prices & History Graph */}
      <div className="min-w-0 flex flex-col justify-between">
        <div>
          <h2
            id="modal-product-title"
            className={`text-[21px] sm:text-[24px] font-bold ink-primary tracking-[-0.025em] leading-tight ${
              onClose ? 'pr-10' : ''
            }`}
          >
            {product.name}
          </h2>
          <p
            id="modal-product-subtitle"
            className="text-[13.5px] ink-secondary font-normal mt-1"
          >
            {product.subtitle || `${product.brand} · ${product.variant}`}
          </p>

          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="inline-flex items-center subtle-glass rounded-full px-3.5 py-1 text-[12px] font-medium ink-primary">
              Available across {inStockCount} {inStockCount === 1 ? 'store' : 'stores'}
            </span>
          </div>

          <div className="grid grid-cols-2 items-center mt-5 pb-4 border-b hairline-border">
            <div>
              <div className="text-[12px] ink-secondary font-normal">Lowest price</div>
              <div
                id="modal-lowest-price"
                className="text-[26px] sm:text-[28px] font-bold ink-primary leading-tight tracking-[-0.03em] mt-0.5"
              >
                {lowestPrice}
              </div>
            </div>
            <div className="pl-5 border-l hairline-border">
              <div className="text-[12px] ink-secondary font-normal">Highest price</div>
              <div
                id="modal-highest-price"
                className="text-[19px] sm:text-[20px] font-semibold ink-secondary leading-tight mt-1"
              >
                {highestPrice}
              </div>
            </div>
          </div>
        </div>

        <PriceHistoryChart
          points={historyPoints}
          storeLabel={activeStore || 'Best Store'}
          timeframe={timeframe}
          onTimeframeChange={setTimeframe}
        />
      </div>

      {/* Column 3: Store Offers & Cart Controls */}
      <div className={`flex flex-col justify-between ${standalone ? 'pt-1' : 'pt-2 lg:pt-6'}`}>
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-[14.5px] font-semibold ink-primary">Compare Stores</h3>
            {unifiedLastUpdated && (
              <span className="text-[11px] ink-muted shrink-0">{unifiedLastUpdated}</span>
            )}
          </div>

          {offersError && onRetryOffers && (
            <RetryErrorBanner message={offersError} onRetry={onRetryOffers} />
          )}

          <div
            id="modal-stores-list"
            className="space-y-2 max-h-[268px] overflow-y-auto pr-0.5"
          >
            {isLoadingOffers ? (
              <ProductOffersSkeleton count={4} />
            ) : sortedOffers.length > 0 ? (
              <div id="modal-stores-list-content" className="space-y-2">
                {sortedOffers.map((offer) => {
                  const isSelected = activeStore === offer.key;
                  const outOfStock = !offer.inStock;
                  return (
                    <div
                      key={offer.key}
                      data-store-key={offer.key}
                      onClick={() => setActiveStore(offer.key)}
                      className={`modal-store-row cursor-pointer rounded-[20px] ${
                        isSelected ? 'active-glass-box' : 'subtle-glass'
                      } px-3.5 py-2.5 flex items-center justify-between gap-2 transition ${
                        outOfStock ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold ink-primary truncate">
                          {offer.key}
                        </div>
                        <div className="text-[11px] ink-muted mt-0.5">
                          {outOfStock ? 'Out of stock' : offer.deliveryEta}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[13.5px] font-bold ${
                            outOfStock ? 'ink-muted line-through' : 'ink-primary'
                          }`}
                        >
                          {formatINR(offer.price)}
                        </span>
                        <button
                          type="button"
                          disabled={outOfStock}
                          aria-disabled={outOfStock}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (outOfStock) return;
                            openExternalStoreSearch(
                              offer.key,
                              `${product.name} ${product.variant}`,
                            );
                          }}
                          className={`btn-light-pill h-[28px] px-2.5 text-[11px] font-medium ${
                            outOfStock ? 'opacity-50 !cursor-not-allowed' : ''
                          }`}
                          title={outOfStock ? 'Out of stock' : `Open on ${offer.key}`}
                        >
                          Visit ↗
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                id="modal-no-stores-message"
                className="subtle-glass rounded-[18px] p-4 text-[12px] leading-relaxed ink-secondary"
              >
                No active stores match this product. Enable stores in Filters or Profile.
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 mt-5">
          <button
            type="button"
            id="modal-bookmark-button"
            onClick={() => toggleWishlist(product.id)}
            className="btn-light-pill w-[44px] h-[44px] !p-0 shrink-0"
            title="Save to wishlist"
            aria-label="Save to wishlist"
          >
            <svg
              id="modal-bookmark-icon"
              className="w-4 h-4 ink-primary"
              fill={liked ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth={1.9}
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 4h12a1 1 0 011 1v16l-7-4-7 4V5a1 1 0 011-1z"
              />
            </svg>
          </button>

          <ShareMenu
            shareUrl={sharePath}
            title={`${product.name} — Daam`}
            text={`${product.name} (${product.variant}) — compare prices on Daam`}
            onCopied={(ok) => showToast(ok ? 'Product link copied' : 'Could not copy link')}
          />

          <div id="modal-cart-action-area" className="flex-1 flex items-center gap-2 min-w-0">
            <QuantityStepper
              quantity={qty}
              size="lg"
              addButtonVariant="dark"
              onIncrement={() => updateCartQuantity(product.id, 1)}
              onDecrement={() => updateCartQuantity(product.id, -1)}
            />
            {qty > 0 && (
              <button
                type="button"
                onClick={handleGoToCart}
                className="btn-light-pill h-[44px] px-3.5 text-[12px] font-semibold shrink-0"
              >
                Cart →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
