'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  buildProductFromDetail,
  getOfferMeta,
  getProductDetailFromApi,
  getProductPriceHistory,
  retailersConfig,
  type ApiProductDetailResponse,
  type Product,
  type StoreOffer,
  type TimeframePeriod,
} from '@/lib/api';
import { copyToClipboardSafe, formatINR, getProductStorePrice } from '@/lib/format';
import { useDaam } from '@/context/DaamContext';
import { ProductArtwork } from './ProductArtwork';
import { ProductOffersSkeleton, RetryErrorBanner } from './AsyncStates';

const TIMEFRAMES: readonly TimeframePeriod[] = ['1M', '3M', '6M', '1Y'];

interface ProductComparisonCardProps {
  product: Product;
  offers: StoreOffer[];
  initialDetail?: ApiProductDetailResponse | null;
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
  initialDetail = null,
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
    connectedSources,
    openExternalStoreSearch,
    showToast,
  } = useDaam();

  const [detail, setDetail] = useState<ApiProductDetailResponse | null>(initialDetail);
  const [activeStore, setActiveStore] = useState<string>('');
  const [timeframe, setTimeframe] = useState<TimeframePeriod>('1M');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  const shareWrapperRef = useRef<HTMLDivElement>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setDetail(initialDetail);
    setHoveredIdx(null);
  }, [initialDetail, product.id]);

  // Fetch live multi-store comparisons and 1M/3M/6M/1Y price history snapshots from SQLite API.
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const targetId = product.canonicalId || product.id;

    void getProductDetailFromApi(targetId, controller.signal)
      .then((fresh) => {
        if (!active || !fresh) return;
        setDetail(fresh);
      })
      .catch(() => {
        // Keep passed-in offers/product smoothly when offline or during rapid modal switches.
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [product.canonicalId, product.id]);

  const effectiveProduct = useMemo(
    () => (detail ? buildProductFromDetail(detail) : product),
    [detail, product],
  );

  const effectiveOffers = useMemo(() => {
    if (!detail) return offers;
    const knownKeys = new Set(retailersConfig.map((r) => r.key));
    const storeConfigs = [
      ...retailersConfig,
      ...Object.keys(effectiveProduct.storePriceMap)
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

    const fromDetail = storeConfigs
      .filter(
        (store) =>
          (connectedSources[store.key] !== false || !knownKeys.has(store.key)) &&
          getProductStorePrice(effectiveProduct, store) !== null,
      )
      .map((store) => {
        const price = getProductStorePrice(effectiveProduct, store) ?? 0;
        const meta = getOfferMeta(effectiveProduct, store);
        return {
          ...store,
          ...meta,
          price,
          formattedPrice: formatINR(price),
        };
      });

    return fromDetail.length > 0 ? fromDetail : offers;
  }, [connectedSources, detail, effectiveProduct, offers]);

  // Keep in-stock offers sorted first by lowest price, out-of-stock muted at the bottom.
  const sortedOffers = useMemo(
    () =>
      [...effectiveOffers].sort((a, b) => {
        if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
        return a.price - b.price;
      }),
    [effectiveOffers],
  );

  useEffect(() => {
    setActiveStore(sortedOffers[0]?.key || '');
    setTimeframe('1M');
    setHoveredIdx(null);
    setShareOpen(false);
    setCopiedLink(false);
    // Reset active store, timeframe, and share popover when switching products.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  // Keep selected store valid when offers update after live fetch.
  useEffect(() => {
    if (!sortedOffers.length) return;
    if (!activeStore || !sortedOffers.some((o) => o.key === activeStore)) {
      setActiveStore(sortedOffers[0].key);
    }
  }, [activeStore, sortedOffers]);

  // Close custom share popover on outside click or Escape.
  useEffect(() => {
    if (!shareOpen) return;
    const onDocClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (shareWrapperRef.current && target && !shareWrapperRef.current.contains(target)) {
        setShareOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShareOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [shareOpen]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const inStockPrices = sortedOffers.filter((o) => o.inStock).map((o) => o.price);
  const allPrices = inStockPrices.length ? inStockPrices : sortedOffers.map((o) => o.price);
  const lowestPrice = allPrices.length ? formatINR(Math.min(...allPrices)) : '—';
  const highestPrice = allPrices.length ? formatINR(Math.max(...allPrices)) : '—';
  const qty = cart[effectiveProduct.id] || cart[product.id] || 0;
  const liked = wishlist.has(effectiveProduct.id) || wishlist.has(product.id);
  const inStockCount = sortedOffers.filter((o) => o.inStock).length;
  const allOutOfStock = sortedOffers.length > 0 && inStockCount === 0;
  const unifiedLastUpdated = sortedOffers[0]?.lastUpdated;

  const chart = useMemo(() => {
    const activeOffer = sortedOffers.find((o) => o.key === activeStore) ?? sortedOffers[0];
    const ptsData = getProductPriceHistory(
      effectiveProduct,
      activeStore || activeOffer?.key || '',
      timeframe,
      activeOffer?.price || 1000,
      detail,
    );
    const vals = ptsData.map((p) => p.price);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = max - min;
    const n = vals.length;
    const coords = ptsData.map((pt, i) => ({
      x: 8 + (i * 264) / Math.max(1, n - 1),
      y: range === 0 ? 48 : 78 - ((pt.price - min) / range) * 52,
      price: pt.price,
      label: pt.label ?? (pt.timestamp ? new Date(pt.timestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Latest'),
    }));
    const line = coords
      .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L272 84 L8 84 Z`;
    const last = coords[n - 1] ?? { x: 272, y: 48, price: 0, label: 'Latest' };
    return { line, area, coords, cx: last.x, cy: last.y };
  }, [activeStore, detail, effectiveProduct, sortedOffers, timeframe]);

  const activePoint =
    hoveredIdx !== null && chart.coords[hoveredIdx]
      ? chart.coords[hoveredIdx]
      : chart.coords[chart.coords.length - 1] ?? null;

  const handleChartPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!chart.coords.length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((event.clientX - rect.left) / rect.width) * 280;
    let closest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < chart.coords.length; i++) {
      const dist = Math.abs(chart.coords[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        closest = i;
      }
    }
    setHoveredIdx(closest);
  };

  const getShareUrl = () =>
    `${window.location.origin}/product/${encodeURIComponent(product.id)}`;

  const handleShareTrigger = async () => {
    const shareUrl = getShareUrl();
    // Only invoke the native OS share sheet on true touch-only mobile viewports.
    const isTouchOnlyMobile =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: coarse) and (hover: none)').matches &&
      window.innerWidth <= 768;

    if (
      isTouchOnlyMobile &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({
          title: `${product.name} — Daam`,
          text: `Compare prices for ${product.name} (${product.variant}) on Daam.`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // Fall through to custom liquid-glass popover.
      }
    }

    setShareOpen((prev) => !prev);
  };

  const handleCopyShareLink = async () => {
    const ok = await copyToClipboardSafe(getShareUrl());
    if (ok) {
      setCopiedLink(true);
      showToast('Product link copied');
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => {
        setCopiedLink(false);
        setShareOpen(false);
      }, 1400);
    } else {
      showToast('Could not copy link');
    }
  };

  const handleShareWhatsApp = () => {
    const shareUrl = getShareUrl();
    const message = `${product.name} (${product.variant}) — compare prices on Daam: ${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
    setShareOpen(false);
  };

  const handleShareX = () => {
    const shareUrl = getShareUrl();
    const text = `Compare prices for ${product.name} (${product.variant}) on Daam`;
    window.open(
      `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`,
      '_blank',
      'noopener,noreferrer',
    );
    setShareOpen(false);
  };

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
          <ProductArtwork product={effectiveProduct} className="w-[144px] h-[144px] lg:w-[156px] lg:h-[156px]" />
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
            {effectiveProduct.name}
          </h2>
          <p
            id="modal-product-subtitle"
            className="text-[13.5px] ink-secondary font-normal mt-1"
          >
            {effectiveProduct.subtitle || `${effectiveProduct.brand} · ${effectiveProduct.variant}`}
          </p>

          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="inline-flex items-center subtle-glass rounded-full px-3.5 py-1 text-[12px] font-medium ink-primary">
              {allOutOfStock
                ? 'Currently out of stock'
                : `Available across ${inStockCount} ${inStockCount === 1 ? 'store' : 'stores'}`}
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

        {/* Price History Chart */}
        <div className="mt-4 rounded-[20px] subtle-glass p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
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
                  onClick={() => {
                    setTimeframe(period);
                    setHoveredIdx(null);
                  }}
                  className={`modal-tf-btn px-2.5 py-1 rounded-full cursor-pointer ${
                    timeframe === period ? 'btn-dark-pill' : ''
                  }`}
                >
                  {period}
                </button>
              ))}
            </div>
          </div>
          <div className="relative">
            {hoveredIdx !== null && activePoint && (
              <div
                className="pointer-events-none absolute -top-1 z-10 -translate-x-1/2 rounded-full liquid-glass-strong px-2.5 py-0.5 text-[10.5px] font-semibold ink-primary whitespace-nowrap"
                style={{
                  left: `${Math.min(82, Math.max(18, (activePoint.x / 280) * 100))}%`,
                }}
              >
                {activePoint.label} · {formatINR(activePoint.price)}
              </div>
            )}
            <svg
              className="w-full h-[96px] overflow-visible touch-none cursor-crosshair"
              viewBox="0 0 280 96"
              role="img"
              aria-label="Price history chart"
              onPointerMove={handleChartPointerMove}
              onPointerLeave={() => setHoveredIdx(null)}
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
              {hoveredIdx !== null && activePoint && (
                <line
                  x1={activePoint.x}
                  y1="10"
                  x2={activePoint.x}
                  y2="84"
                  stroke="var(--ink-muted)"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              )}
              <circle
                id="demo-history-dot"
                cx={activePoint?.x ?? chart.cx}
                cy={activePoint?.y ?? chart.cy}
                r="4"
                fill="var(--chart-stroke)"
                stroke="var(--bg-canvas)"
                strokeWidth="2"
              />
            </svg>
          </div>
        </div>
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
                              `${effectiveProduct.name} ${effectiveProduct.variant}`,
                              offer.productUrl,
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
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 4h12a1 1 0 011 1v16l-7-4-7 4V5a1 1 0 011-1z"
              />
            </svg>
          </button>

          {/* Custom Liquid-Glass Share Popover Anchor */}
          <div ref={shareWrapperRef} className="relative shrink-0">
            <button
              type="button"
              id="modal-share-button"
              onClick={() => void handleShareTrigger()}
              className={`btn-light-pill w-[44px] h-[44px] !p-0 ${
                shareOpen ? 'active-glass-box' : ''
              }`}
              title="Share product link"
              aria-label="Share product link"
              aria-haspopup="menu"
              aria-expanded={shareOpen}
            >
              <svg
                className="w-4 h-4 ink-primary"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle cx="18" cy="5" r="2.75" />
                <circle cx="6" cy="12" r="2.75" />
                <circle cx="18" cy="19" r="2.75" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 10.7l7-4.4M8.5 13.3l7 4.4" />
              </svg>
            </button>

            {shareOpen && (
              <div
                role="menu"
                aria-label="Share options"
                className="absolute bottom-[54px] left-0 sm:left-1/2 sm:-translate-x-1/2 w-[176px] rounded-[20px] liquid-glass-strong p-1.5 z-40 space-y-0.5 text-left"
                style={{
                  background: 'var(--popover-surface)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleCopyShareLink()}
                  className="w-full h-[34px] px-3 rounded-full flex items-center gap-2.5 text-[12.5px] font-medium ink-primary hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      <span className="font-semibold">✓ Copied</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-3.5 h-3.5 ink-secondary shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
                        <rect x="9" y="9" width="11" height="11" rx="2" />
                        <path strokeLinecap="round" d="M5 15V6a2 2 0 012-2h9" />
                      </svg>
                      <span>Copy link</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleShareWhatsApp}
                  className="w-full h-[34px] px-3 rounded-full flex items-center gap-2.5 text-[12.5px] font-medium ink-primary hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5 ink-secondary shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 11.5a8.4 8.4 0 01-12.5 7.3L3 20l1.3-5.3A8.4 8.4 0 1121 11.5z" />
                  </svg>
                  <span>WhatsApp</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleShareX}
                  className="w-full h-[34px] px-3 rounded-full flex items-center gap-2.5 text-[12.5px] font-medium ink-primary hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5 ink-secondary shrink-0" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M18.244 2H21.5l-7.11 8.126L22.75 22h-6.54l-5.12-6.695L5.23 22H1.97l7.61-8.698L1.5 2h6.71l4.63 6.122L18.244 2zm-1.14 18.04h1.804L7.23 3.857H5.294L17.104 20.04z" />
                  </svg>
                  <span>X</span>
                </button>
              </div>
            )}
          </div>

          <div id="modal-cart-action-area" className="flex-1 flex items-center gap-2 min-w-0">
            {qty === 0 ? (
              <button
                type="button"
                onClick={() => updateCartQuantity(product.id, 1)}
                className="btn-dark-pill flex-1 h-[44px] text-[13.5px] whitespace-nowrap"
              >
                <span>+ Add to Cart</span>
              </button>
            ) : (
              <>
                <div className="qty-stepper-pill flex-1 h-[44px] px-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => updateCartQuantity(product.id, -1)}
                    className="qty-stepper-btn !w-8 !h-8"
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <span className="text-[12.5px] font-semibold truncate px-1">{qty} in cart</span>
                  <button
                    type="button"
                    onClick={() => updateCartQuantity(product.id, 1)}
                    className="qty-stepper-btn !w-8 !h-8"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleGoToCart}
                  className="btn-light-pill h-[44px] px-3.5 text-[12px] font-semibold shrink-0"
                >
                  Cart →
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
