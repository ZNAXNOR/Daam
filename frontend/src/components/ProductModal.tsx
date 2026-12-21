'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getProductPriceHistory, type TimeframePeriod } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useDaam } from '@/context/DaamContext';
import { OriginModal } from './OriginModal';
import { ProductArtwork } from './ProductArtwork';

const TIMEFRAMES: readonly TimeframePeriod[] = ['1M', '3M', '6M', '1Y'];

export function ProductModal() {
  const router = useRouter();
  const {
    productModal,
    closeProductModal,
    getAvailableStoreOffers,
    cart,
    updateCartQuantity,
    wishlist,
    toggleWishlist,
    openExternalStoreSearch,
  } = useDaam();

  const product = productModal.data;
  const [activeStore, setActiveStore] = useState<string>('');
  const [timeframe, setTimeframe] = useState<TimeframePeriod>('1M');

  const offers = useMemo(() => {
    if (!product) return [];
    return [...getAvailableStoreOffers(product)].sort((a, b) => a.price - b.price);
  }, [getAvailableStoreOffers, product]);

  useEffect(() => {
    if (product && productModal.isOpen) {
      setActiveStore(offers[0]?.key || '');
      setTimeframe('1M');
    }
    // Reset selection when modal opens for a product.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id, productModal.isOpen]);

  const prices = offers.map((o) => o.price);
  const lowestPrice = prices.length ? formatINR(Math.min(...prices)) : '—';
  const highestPrice = prices.length ? formatINR(Math.max(...prices)) : '—';
  const qty = product ? cart[product.id] || 0 : 0;
  const liked = product ? wishlist.has(product.id) : false;

  const chart = useMemo(() => {
    if (!product) {
      return {
        line: 'M8 54 L60 46 L112 58 L164 38 L216 44 L272 30',
        area: 'M8 54 L60 46 L112 58 L164 38 L216 44 L272 30 L272 84 L8 84 Z',
        cx: 272,
        cy: 30,
      };
    }
    const ptsData = getProductPriceHistory(
      product,
      activeStore,
      timeframe,
      offers[0]?.price || 1000,
    );
    const vals = ptsData.map((p) => p.price);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = Math.max(1, max - min);
    const n = vals.length;
    const pts = vals.map((v, i) => ({
      x: 8 + (i * 264) / Math.max(1, n - 1),
      y: 78 - ((v - min) / range) * 52,
    }));
    const line = pts
      .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L272 84 L8 84 Z`;
    const last = pts[n - 1] ?? { x: 272, y: 30 };
    return { line, area, cx: last.x, cy: last.y };
  }, [activeStore, offers, product, timeframe]);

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
      panelClassName="liquid-glass-strong origin-modal-panel product-modal-panel relative rounded-[28px] p-6 sm:p-8"
    >
      {product && (
        <>
          <button
            type="button"
            onClick={closeProductModal}
            className="btn-light-pill absolute top-5 right-5 w-9 h-9 !p-0 text-[14px] z-10"
            aria-label="Close product details"
          >
            ✕
          </button>

          {/* Column 1: Product Artwork (real imageUrl with SVG fallback) */}
          <div className="flex items-center justify-center">
            <div className="w-full h-[210px] rounded-[22px] subtle-glass flex items-center justify-center overflow-hidden p-3">
              <ProductArtwork product={product} className="w-[156px] h-[156px]" />
            </div>
          </div>

          {/* Column 2: Specs, Prices & History Graph */}
          <div className="min-w-0 flex flex-col justify-between">
            <div>
              <h2
                id="modal-product-title"
                className="text-[22px] sm:text-[24px] font-bold ink-primary tracking-[-0.025em] leading-tight"
              >
                {product.name}
              </h2>
              <p
                id="modal-product-subtitle"
                className="text-[13.5px] ink-secondary font-normal mt-1"
              >
                {product.subtitle || `${product.brand} · ${product.variant}`}
              </p>

              <div className="inline-flex items-center gap-2 subtle-glass rounded-full px-3.5 py-1 mt-3">
                <span id="modal-store-count-badge" className="text-[12px] font-medium ink-primary">
                  Available across {offers.length} {offers.length === 1 ? 'store' : 'stores'}
                </span>
              </div>

              <div className="grid grid-cols-2 items-center mt-5 pb-4 border-b hairline-border">
                <div>
                  <div className="text-[12px] ink-secondary font-normal">Lowest price</div>
                  <div
                    id="modal-lowest-price"
                    className="text-[28px] font-bold ink-primary leading-tight tracking-[-0.03em] mt-0.5"
                  >
                    {lowestPrice}
                  </div>
                </div>
                <div className="pl-5 border-l hairline-border">
                  <div className="text-[12px] ink-secondary font-normal">Highest price</div>
                  <div
                    id="modal-highest-price"
                    className="text-[20px] font-semibold ink-secondary leading-tight mt-1"
                  >
                    {highestPrice}
                  </div>
                </div>
              </div>
            </div>

            {/* Price History Chart */}
            <div className="mt-4 rounded-[20px] subtle-glass p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div>
                  <div className="text-[13px] font-semibold ink-primary">Price History</div>
                  <div
                    id="modal-chart-store-label"
                    className="text-[11px] ink-secondary font-normal mt-0.5"
                  >
                    {activeStore || 'Best Store'} · {timeframe} trend
                  </div>
                </div>
                <div className="flex items-center gap-1 subtle-glass rounded-full p-1 text-[10.5px] font-semibold">
                  {TIMEFRAMES.map((period) => (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setTimeframe(period)}
                      className={`modal-tf-btn px-2.5 py-1 rounded-full cursor-pointer ${
                        timeframe === period ? 'btn-dark-pill' : ''
                      }`}
                    >
                      {period}
                    </button>
                  ))}
                </div>
              </div>
              <svg
                className="w-full h-[96px] overflow-visible"
                viewBox="0 0 280 96"
                role="img"
                aria-label="Price history chart"
              >
                <g stroke="var(--chart-grid)" strokeDasharray="3 4">
                  <line x1="8" y1="16" x2="272" y2="16" />
                  <line x1="8" y1="48" x2="272" y2="48" />
                  <line x1="8" y1="80" x2="272" y2="80" />
                </g>
                <path
                  id="demo-history-area"
                  d={chart.area}
                  fill="var(--ink-primary)"
                  fillOpacity="0.07"
                />
                <path
                  id="demo-history-line"
                  d={chart.line}
                  fill="none"
                  stroke="var(--chart-stroke)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  id="demo-history-dot"
                  cx={chart.cx}
                  cy={chart.cy}
                  r="4"
                  fill="var(--chart-stroke)"
                  stroke="var(--bg-canvas)"
                  strokeWidth="2"
                />
              </svg>
            </div>
          </div>

          {/* Column 3: Store Offers & Cart Controls */}
          <div className="flex flex-col justify-between pt-2 lg:pt-6">
            <div>
              <h3 className="text-[14.5px] font-semibold ink-primary mb-3">Compare Stores</h3>
              <div id="modal-stores-list" className="space-y-2 max-h-[245px] overflow-y-auto pr-0.5">
                {offers.length > 0 ? (
                  <div id="modal-stores-list-content" className="space-y-2">
                    {offers.map((offer) => {
                      const isSelected = activeStore === offer.key;
                      return (
                        <div
                          key={offer.key}
                          data-store-key={offer.key}
                          onClick={() => setActiveStore(offer.key)}
                          className={`modal-store-row cursor-pointer h-[50px] rounded-full ${
                            isSelected ? 'active-glass-box' : 'subtle-glass'
                          } px-4 flex items-center justify-between transition`}
                        >
                          <span className="text-[13px] font-semibold ink-primary">{offer.key}</span>
                          <div className="flex items-center gap-2.5">
                            <span className="text-[13.5px] font-bold ink-primary">
                              {formatINR(offer.price)}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openExternalStoreSearch(
                                  offer.key,
                                  `${product.name} ${product.variant}`,
                                );
                              }}
                              className="btn-light-pill h-[28px] px-2.5 text-[11px] font-medium"
                              title={`Open on ${offer.key}`}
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

            <div className="flex items-center gap-2.5 mt-5">
              <button
                type="button"
                id="modal-bookmark-button"
                onClick={() => toggleWishlist(product.id)}
                className="btn-light-pill w-[46px] h-[46px] !p-0 shrink-0"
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
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 4h12a1 1 0 011 1v16l-7-4-7 4V5a1 1 0 011-1z"
                  />
                </svg>
              </button>

              <div id="modal-cart-action-area" className="flex-1 flex items-center gap-2">
                {qty === 0 ? (
                  <button
                    type="button"
                    onClick={() => updateCartQuantity(product.id, 1)}
                    className="btn-dark-pill flex-1 h-[46px] text-[14px]"
                  >
                    <span>+ Add to Cart</span>
                  </button>
                ) : (
                  <>
                    <div className="qty-stepper-pill flex-1 h-[46px] px-1.5">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(product.id, -1)}
                        className="qty-stepper-btn !w-9 !h-9"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="text-[13.5px] font-semibold">{qty} in cart</span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(product.id, 1)}
                        className="qty-stepper-btn !w-9 !h-9"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleGoToCart}
                      className="btn-light-pill h-[46px] px-4 text-[12.5px] font-semibold shrink-0"
                    >
                      Cart →
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </OriginModal>
  );
}

