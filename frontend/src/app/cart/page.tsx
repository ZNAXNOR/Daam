'use client';

import { Suspense, useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  getOfferMeta,
  getRetailers,
  productsData,
  retailersConfig,
  type Product,
  type RetailerConfig,
} from '@/lib/api';
import { formatINR, getProductStorePrice } from '@/lib/format';
import { useDaam } from '@/context/DaamContext';
import { ProductArtwork } from '@/components/ProductArtwork';
import { CartComparisonSkeleton, RetryErrorBanner } from '@/components/AsyncStates';

interface StoreBreakdownItem {
  prod: Product;
  qty: number;
  price: number;
  lineTotal: number;
  deliveryEta: string;
  inStock: boolean;
  lastUpdated: string;
}

interface StoreBreakdown extends RetailerConfig {
  items: StoreBreakdownItem[];
  missing: number;
  outOfStockCount: number;
  subtotal: number;
  total: number;
  complete: boolean;
  lastUpdated: string;
}

function CartContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const stage = searchParams.get('stage') === 'compare' ? 'compare' : 'universal';

  const {
    previousRoute,
    catalogProducts,
    cartStats,
    updateCartQuantity,
    setCartQuantity,
    clearEntireCart,
    connectedSources,
    openProductModal,
    openExternalStoreSearch,
    showToast,
  } = useDaam();

  const allCatalog = useMemo(
    () => (catalogProducts.length ? catalogProducts : [...productsData]),
    [catalogProducts],
  );

  const backLabel = previousRoute === '/results' ? 'Back to Search Results' : 'Back to Home';
  const [isRefreshingCompare, setIsRefreshingCompare] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  const retryCompare = useCallback(async () => {
    setIsRefreshingCompare(true);
    setCompareError(null);
    try {
      await getRetailers();
    } catch {
      setCompareError('Could not refresh store basket totals. Please try again.');
    } finally {
      setIsRefreshingCompare(false);
    }
  }, []);

  const openCompareStage = () => {
    if (cartStats.totalUnits === 0) {
      showToast('Add at least 1 product to compare across stores');
      return;
    }
    router.push('/cart?stage=compare');
  };

  const breakdowns = useMemo<StoreBreakdown[]>(() => {
    if (!cartStats.totalUnits) return [];
    const activeRetailers = retailersConfig.filter((s) => connectedSources[s.key]);
    return activeRetailers
      .map((store) => {
        let subtotal = 0;
        let missing = 0;
        let outOfStockCount = 0;
        const items: StoreBreakdownItem[] = [];
        for (const [id, qty] of cartStats.entries) {
          const prod = allCatalog.find((p) => p.id === id);
          if (!prod) continue;
          const price = getProductStorePrice(prod, store);
          if (price === null) {
            missing++;
            continue;
          }
          const meta = getOfferMeta(prod, store);
          if (meta.inStock) {
            subtotal += price * qty;
          } else {
            outOfStockCount++;
          }
          items.push({
            prod,
            qty,
            price,
            lineTotal: price * qty,
            deliveryEta: meta.deliveryEta,
            inStock: meta.inStock,
            lastUpdated: meta.lastUpdated,
          });
        }
        if (!items.length) return null;
        return {
          ...store,
          items,
          missing,
          outOfStockCount,
          subtotal,
          total: subtotal + store.deliveryCharge,
          complete: missing === 0 && outOfStockCount === 0,
          lastUpdated: items[0]?.lastUpdated ?? store.defaultLastUpdated,
        };
      })
      .filter((b): b is StoreBreakdown => b !== null);
  }, [allCatalog, cartStats, connectedSources]);

  const lowestTotal = useMemo(() => {
    if (!breakdowns.length) return Infinity;
    const completeBaskets = breakdowns.filter((b) => b.complete);
    return completeBaskets.length
      ? Math.min(...completeBaskets.map((b) => b.total))
      : Math.min(...breakdowns.map((b) => b.total));
  }, [breakdowns]);

  if (stage === 'compare') {
    return (
      <main
        id="view-cart"
        className="view-section flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-2 pb-16"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/cart"
              className="btn-dark-pill h-[38px] px-4 text-[13px] flex items-center gap-2 no-underline"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m6-6l-6 6 6 6" />
              </svg>
              <span>Back to Universal Cart</span>
            </Link>

            <Link
              href={previousRoute}
              className="btn-light-pill h-[38px] px-4 text-[13px] font-medium flex items-center gap-2 no-underline"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m6-6l-6 6 6 6" />
              </svg>
              <span className="back-btn-label">{backLabel}</span>
            </Link>
          </div>

          <div className="hidden md:flex items-center gap-2 subtle-glass rounded-full px-4 py-1.5 text-[12px] font-medium">
            <span className="w-5 h-5 rounded-full subtle-glass flex items-center justify-center text-[10.5px] ink-primary">
              ✓
            </span>
            <span className="ink-secondary">Universal Cart</span>
            <span className="ink-muted mx-1">→</span>
            <span className="w-5 h-5 rounded-full btn-dark-pill !text-[10.5px] pointer-events-none">
              2
            </span>
            <span className="ink-primary font-semibold">Store-wise Comparison</span>
          </div>
        </div>

        <div className="liquid-glass rounded-[28px] p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div className="flex items-start gap-3">
              <svg
                className="w-7 h-7 ink-primary mt-0.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.85}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 4h2l2.4 11.2a2 2 0 002 1.6h7.8a2 2 0 001.9-1.4L21 7H6"
                />
                <circle cx="9.5" cy="19.5" r="1.5" />
                <circle cx="17" cy="19.5" r="1.5" />
              </svg>
              <div>
                <h1 className="text-[22px] font-bold ink-primary tracking-[-0.025em] leading-tight">
                  Compare Your Cart
                </h1>
                <p className="text-[13.5px] ink-secondary font-normal mt-0.5">
                  Full basket totals including delivery charges across your enabled stores.
                </p>
              </div>
            </div>

            <span
              id="storewise-items-badge"
              className="btn-light-pill px-4 py-2 text-[13px] font-semibold pointer-events-none"
            >
              {cartStats.totalUnits} {cartStats.totalUnits === 1 ? 'item' : 'items'} in cart
            </span>
          </div>

          {compareError && (
            <RetryErrorBanner message={compareError} onRetry={() => void retryCompare()} />
          )}

          {isRefreshingCompare ? (
            <CartComparisonSkeleton count={4} />
          ) : (
            <div
              id="storewise-comparison-grid"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
            >
              {cartStats.totalUnits === 0 ? (
                <div className="col-span-full py-12 text-center ink-secondary">
                  Your cart is empty.
                </div>
              ) : breakdowns.length === 0 ? (
                <div className="col-span-full py-12 text-center ink-secondary">
                  Enable connected stores in your Profile to compare basket totals.
                </div>
              ) : (
                breakdowns.map((store) => {
                  const isBest = store.complete && store.total === lowestTotal;
                  const queryTerms = store.items
                    .filter((i) => i.inStock)
                    .map((i) => i.prod.name)
                    .join(' ');
                  const inStockItemCount = store.items.filter((i) => i.inStock).length;
                  const allOutOfStock = inStockItemCount === 0;
                  return (
                    <div
                      key={store.key}
                      className={`liquid-glass rounded-[24px] p-5 flex flex-col justify-between ${
                        isBest ? 'active-glass-box' : ''
                      }`}
                    >
                      <div>
                        <div className="pb-3.5 mb-3.5 border-b hairline-border">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[15px] ink-primary">{store.key}</span>
                            <span className="subtle-glass rounded-full px-3 py-0.5 text-[11px] font-medium ink-secondary">
                              {store.complete
                                ? 'Full basket'
                                : `${inStockItemCount}/${cartStats.uniqueCount} in stock`}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-1 text-[11px] ink-muted">
                            <span>ETA: {store.items[0]?.deliveryEta ?? store.defaultEta}</span>
                            <span>{store.lastUpdated}</span>
                          </div>
                        </div>

                        <div className="space-y-3 pb-3.5 mb-3.5 border-b hairline-border">
                          {store.items.map((item) => (
                            <div
                              key={item.prod.id}
                              className={`flex justify-between gap-2 ${
                                item.inStock ? '' : 'opacity-60'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[12.5px] font-semibold ink-primary truncate">
                                    {item.prod.name}
                                  </span>
                                  {!item.inStock && (
                                    <span className="subtle-glass rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase ink-muted">
                                      Out of Stock
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] ink-muted">
                                  Qty {item.qty} · {formatINR(item.price)}
                                  {item.inStock ? ` · ${item.deliveryEta}` : ''}
                                </div>
                              </div>
                              <span
                                className={`text-[13px] font-semibold shrink-0 ${
                                  item.inStock ? 'ink-primary' : 'ink-muted line-through'
                                }`}
                              >
                                {formatINR(item.lineTotal)}
                              </span>
                            </div>
                          ))}
                          {store.missing > 0 && (
                            <p className="text-[11px] ink-muted">
                              {store.missing} item(s) unavailable on this store.
                            </p>
                          )}
                          {store.outOfStockCount > 0 && (
                            <p className="text-[11px] ink-muted">
                              {store.outOfStockCount} item(s) currently out of stock (excluded from
                              subtotal).
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5 text-[12.5px] ink-secondary mb-4">
                          <div className="flex justify-between">
                            <span>Subtotal</span>
                            <span className="font-semibold ink-primary">
                              {formatINR(store.subtotal)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Delivery</span>
                            <span className="font-semibold ink-primary">
                              {store.deliveryCharge === 0
                                ? 'Free'
                                : formatINR(store.deliveryCharge)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="subtle-glass rounded-[18px] px-4 py-3 flex items-center justify-between mb-3.5">
                          <div>
                            <span className="text-[13px] font-semibold ink-primary block">
                              Total
                            </span>
                            {isBest && (
                              <span className="text-[10.5px] font-semibold text-[#16a34a]">
                                Best full-basket price
                              </span>
                            )}
                          </div>
                          <span className="text-[17px] font-bold ink-primary">
                            {formatINR(store.total)}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={allOutOfStock}
                          aria-disabled={allOutOfStock}
                          onClick={() => {
                            if (allOutOfStock) return;
                            openExternalStoreSearch(store.key, queryTerms);
                          }}
                          className={`btn-dark-pill w-full h-[42px] text-[13px] ${
                            allOutOfStock ? 'opacity-50 !cursor-not-allowed' : ''
                          }`}
                        >
                          <span>
                            {allOutOfStock ? 'Out of Stock' : `Checkout on ${store.key} ↗`}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main
      id="view-universal-cart"
      className="view-section flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-2 pb-16"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <Link
            href={previousRoute}
            className="btn-light-pill h-[38px] px-4 text-[13px] font-medium flex items-center gap-2 no-underline"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m6-6l-6 6 6 6" />
            </svg>
            <span className="back-btn-label">{backLabel}</span>
          </Link>

          <div className="hidden sm:flex items-center gap-2 subtle-glass rounded-full px-4 py-1.5 text-[12px] font-medium">
            <span className="w-5 h-5 rounded-full btn-dark-pill !text-[10.5px] pointer-events-none">
              1
            </span>
            <span className="ink-primary font-semibold">Universal Cart</span>
            <span className="ink-muted mx-1">→</span>
            <span className="w-5 h-5 rounded-full subtle-glass flex items-center justify-center text-[10.5px] ink-secondary">
              2
            </span>
            <span className="ink-secondary">Store-wise Comparison</span>
          </div>
        </div>

        {cartStats.totalUnits > 0 && (
          <button
            id="universal-clear-btn"
            type="button"
            onClick={clearEntireCart}
            className="text-[13px] ink-secondary hover:text-rose-500 underline font-medium transition cursor-pointer"
          >
            Clear cart
          </button>
        )}
      </div>

      <div className="liquid-glass rounded-[28px] p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b hairline-border">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-full btn-dark-pill flex items-center justify-center shrink-0 pointer-events-none">
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 4h2l2.4 11.2a2 2 0 002 1.6h7.8a2 2 0 001.9-1.4L21 7H6"
                />
                <circle cx="9.5" cy="19.5" r="1.5" />
                <circle cx="17" cy="19.5" r="1.5" />
              </svg>
            </div>
            <div>
              <h1 className="text-[22px] font-bold ink-primary tracking-[-0.025em] leading-tight">
                Your Universal Cart
              </h1>
              <p className="text-[13.5px] ink-secondary font-normal mt-0.5">
                Adjust product quantities below, then compare complete basket totals across stores.
              </p>
            </div>
          </div>

          <span
            id="universal-cart-count-pill"
            className="btn-light-pill px-4 py-2 text-[13px] font-semibold pointer-events-none"
          >
            {cartStats.totalUnits} {cartStats.totalUnits === 1 ? 'item' : 'items'} in cart
          </span>
        </div>

        <div id="universal-cart-body" className="mt-6">
          {cartStats.totalUnits === 0 ? (
            <div className="py-14 px-6 text-center flex flex-col items-center">
              <h2 className="text-[20px] font-bold ink-primary mb-1.5">
                Your Universal Cart is empty
              </h2>
              <p className="text-[14px] ink-secondary max-w-[420px] mb-6">
                Add products from search results to manage quantities and compare full basket
                totals across stores.
              </p>
              <Link href="/" className="btn-dark-pill h-[44px] px-6 text-[13.5px] no-underline">
                <span>Start Searching →</span>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="lg:col-span-8 space-y-3.5">
                {cartStats.entries.map(([id, qty]) => {
                  const prod = allCatalog.find((p) => p.id === id);
                  if (!prod) return null;
                  const storeCount = Object.keys(prod.storePriceMap).length;
                  return (
                    <div
                      key={prod.id}
                      className="liquid-glass rounded-[22px] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                    >
                      <div
                        onClick={(e) => openProductModal(prod.id, e.currentTarget)}
                        className="flex items-center gap-4 cursor-pointer flex-1 min-w-0"
                      >
                        <div className="w-20 h-20 rounded-[18px] subtle-glass flex items-center justify-center shrink-0 overflow-hidden p-1.5">
                          <ProductArtwork product={prod} className="w-16 h-16" />
                        </div>
                        <div className="min-w-0">
                          <span className="inline-flex subtle-glass rounded-full px-3 py-0.5 text-[11px] font-medium ink-secondary mb-1">
                            Available across {storeCount} stores
                          </span>
                          <h3 className="text-[16px] font-semibold ink-primary truncate">
                            {prod.name}
                          </h3>
                          <p className="text-[13px] ink-secondary font-normal truncate">
                            {prod.variant}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="qty-stepper-pill h-[40px] w-[148px]">
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(prod.id, -1)}
                            className="qty-stepper-btn"
                            aria-label="Decrease quantity"
                          >
                            −
                          </button>
                          <span className="text-[13px] font-semibold px-2">
                            {qty} {qty === 1 ? 'unit' : 'units'}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(prod.id, 1)}
                            className="qty-stepper-btn"
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCartQuantity(prod.id, 0)}
                          className="btn-light-pill w-9 h-9 !p-0"
                          title="Remove item"
                          aria-label="Remove item"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="lg:col-span-4">
                <div className="rounded-[24px] subtle-glass p-6">
                  <span className="inline-flex liquid-glass rounded-full px-3 py-1 text-[11px] font-semibold ink-primary mb-3">
                    STEP 1 OF 2 · UNIVERSAL CART
                  </span>
                  <h3 className="text-[18px] font-bold ink-primary">Ready to compare stores?</h3>
                  <p className="text-[13px] ink-secondary font-normal mt-1">
                    Confirm quantities here, then view side-by-side store basket totals.
                  </p>
                  <div className="mt-5 pt-4 border-t hairline-border space-y-2 text-[13.5px]">
                    <div className="flex justify-between">
                      <span className="ink-secondary">Distinct products</span>
                      <span className="font-semibold ink-primary">{cartStats.uniqueCount}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="ink-secondary">Total units</span>
                      <span className="font-bold text-[16px] ink-primary">
                        {cartStats.totalUnits}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openCompareStage}
                    className="btn-dark-pill w-full h-[46px] text-[13.5px] mt-6"
                  >
                    <span>Compare Store-wise Cart →</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

export default function CartPage() {
  return (
    <Suspense
      fallback={
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-8 pb-16">
          <div className="liquid-glass rounded-[28px] p-10 text-center ink-secondary text-[14px]">
            Loading cart…
          </div>
        </main>
      }
    >
      <CartContent />
    </Suspense>
  );
}

