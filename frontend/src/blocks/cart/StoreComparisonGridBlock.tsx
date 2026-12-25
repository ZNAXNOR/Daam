'use client';

import { useCallback, useMemo, useState } from 'react';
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

/**
 * Step 2 Store-wise basket comparison grid with subtotals, delivery fees,
 * out-of-stock exclusion, and retailer checkout CTAs.
 */
export function StoreComparisonGridBlock() {
  const { cartStats, connectedSources, openExternalStoreSearch } = useDaam();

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
          const prod = productsData.find((p) => p.id === id);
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
  }, [cartStats, connectedSources]);

  const lowestTotal = useMemo(() => {
    if (!breakdowns.length) return Infinity;
    const completeBaskets = breakdowns.filter((b) => b.complete);
    return completeBaskets.length
      ? Math.min(...completeBaskets.map((b) => b.total))
      : Math.min(...breakdowns.map((b) => b.total));
  }, [breakdowns]);

  return (
    <div className="liquid-glass rounded-[28px] p-6 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-start gap-3">
          <svg
            className="w-7 h-7 ink-primary mt-0.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.85}
            viewBox="0 0 24 24"
            aria-hidden="true"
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
                        <span className="text-[13px] font-semibold ink-primary block">Total</span>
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
                      <span>{allOutOfStock ? 'Out of Stock' : `Checkout on ${store.key} ↗`}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
