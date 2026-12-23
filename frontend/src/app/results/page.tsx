'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { retailersConfig, searchProducts } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useDaam, type SortMode } from '@/context/DaamContext';
import { ProductArtwork } from '@/components/ProductArtwork';
import { ResultsGridSkeleton, RetryErrorBanner } from '@/components/AsyncStates';

const SORT_OPTIONS: readonly { mode: SortMode; label: string }[] = [
  { mode: 'relevance', label: 'Relevance' },
  { mode: 'price-asc', label: 'Lowest price first' },
  { mode: 'price-desc', label: 'Highest price first' },
  { mode: 'stores-desc', label: 'Most stores available' },
  { mode: 'name-asc', label: 'Name: A to Z' },
];

function ResultsContent() {
  const searchParams = useSearchParams();
  const {
    activeDropdown,
    setActiveDropdown,
    activeShoppingCategory,
    activeSearchQuery,
    applyScopeFromParams,
    scopeProducts,
    storeOptionsForScope,
    selectedBrands,
    activeStoreFilters,
    connectedSources,
    selectedSpec,
    minPriceFilter,
    maxPriceFilter,
    currentSortMode,
    setSortMode,
    toggleBrandFilter,
    toggleStoreFilter,
    updatePriceBounds,
    setSelectedSpec,
    resetAllFilters,
    filteredProducts,
    isCatalogLoading,
    catalogError,
    refreshCatalog,
    upsertCatalogProducts,
    cart,
    cartStats,
    updateCartQuantity,
    wishlist,
    toggleWishlist,
    openProductModal,
    openExternalStoreSearch,
  } = useDaam();

  const [draftMin, setDraftMin] = useState(String(minPriceFilter));
  const [draftMax, setDraftMax] = useState(String(maxPriceFilter));
  const [isLoadingResults, setIsLoadingResults] = useState(false);
  const [resultsError, setResultsError] = useState<string | null>(null);

  const queryParam = searchParams.get('q') ?? '';
  const categoryParam = searchParams.get('category');

  const retrySearch = useCallback(async () => {
    setIsLoadingResults(true);
    setResultsError(null);
    try {
      const fresh = await searchProducts({ query: queryParam, category: activeShoppingCategory });
      if (fresh.length) {
        upsertCatalogProducts(fresh);
      } else {
        await refreshCatalog();
      }
    } catch {
      setResultsError('Unable to load search results. Please try again.');
    } finally {
      setIsLoadingResults(false);
    }
  }, [activeShoppingCategory, queryParam, refreshCatalog, upsertCatalogProducts]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    if (queryParam || categoryParam) {
      applyScopeFromParams(queryParam, categoryParam);
    } else if (!activeSearchQuery) {
      applyScopeFromParams('', null);
    }

    setIsLoadingResults(true);
    setResultsError(null);
    void searchProducts(
      {
        query: queryParam || undefined,
        category:
          categoryParam === 'Quick Commerce' ||
          categoryParam === 'E-commerce' ||
          categoryParam === 'Pharma' ||
          categoryParam === 'Lab Tests'
            ? categoryParam
            : undefined,
      },
      controller.signal,
    )
      .then((liveRows) => {
        if (!active) return;
        if (liveRows.length) upsertCatalogProducts(liveRows);
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        setResultsError('Unable to reach local SQLite catalog API. Showing cached items if available.');
      })
      .finally(() => {
        if (active) setIsLoadingResults(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
    // Sync URL query params and refresh live SQLite results when route query changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryParam, categoryParam]);

  useEffect(() => {
    setDraftMin(String(minPriceFilter));
  }, [minPriceFilter]);

  useEffect(() => {
    setDraftMax(String(maxPriceFilter));
  }, [maxPriceFilter]);

  const brandCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of scopeProducts) {
      counts.set(p.brand, (counts.get(p.brand) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [scopeProducts]);

  const specOptions = useMemo(() => {
    return [...new Set(scopeProducts.flatMap((p) => p.specifications))].sort((a, b) =>
      a.localeCompare(b),
    );
  }, [scopeProducts]);

  const isSortOpen = activeDropdown === 'sort';
  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.mode === currentSortMode)?.label ?? 'Relevance';
  const rawQuery = activeSearchQuery.trim();

  const commitPriceBounds = () => {
    updatePriceBounds(Number(draftMin || 0), Number(draftMax || 150000));
  };

  return (
    <main
      id="view-results"
      className="view-section flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-3 pb-14"
    >
      <div className="flex flex-col lg:flex-row items-start gap-7">
        {/* Left Filter Sidebar */}
        <aside className="w-full lg:w-[252px] shrink-0 liquid-glass rounded-[24px] p-5">
          <div className="flex items-center justify-between pb-3.5 mb-4 border-b hairline-border">
            <span className="text-[15px] font-semibold ink-primary">Filters</span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-[12px] ink-secondary underline font-medium hover:opacity-75 transition cursor-pointer"
            >
              Clear all
            </button>
          </div>

          {/* Brand Filter */}
          <div className="pb-5 mb-5 border-b hairline-border">
            <div className="text-[13px] font-semibold ink-primary mb-2.5">Brand</div>
            <div id="brand-filters-list" className="space-y-1.5 text-[13px]">
              {brandCounts.length === 0 ? (
                <p className="text-[12px] ink-muted">No brand filters for this search.</p>
              ) : (
                brandCounts.map(([brand, count]) => {
                  const checked = selectedBrands.has(brand);
                  return (
                    <label
                      key={brand}
                      className="flex items-center gap-2.5 cursor-pointer select-none py-0.5"
                    >
                      <input
                        type="checkbox"
                        className="rounded accent-current"
                        checked={checked}
                        onChange={(e) => toggleBrandFilter(brand, e.target.checked)}
                      />
                      <span className={checked ? 'font-semibold ink-primary' : 'ink-secondary'}>
                        {brand} <span className="ink-muted">({count})</span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Price Range */}
          <div className="pb-5 mb-5 border-b hairline-border">
            <div className="text-[13px] font-semibold ink-primary mb-2.5">Price range</div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="min-w-0">
                <span className="block text-[10.5px] font-medium ink-muted mb-1">Min</span>
                <span className="subtle-glass flex items-center h-[36px] rounded-full px-3">
                  <span className="text-[11px] ink-muted mr-1">₹</span>
                  <input
                    id="price-min-input"
                    type="number"
                    min={0}
                    max={200000}
                    step={500}
                    value={draftMin}
                    onChange={(e) => setDraftMin(e.target.value)}
                    onBlur={commitPriceBounds}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitPriceBounds();
                    }}
                    className="w-full min-w-0 bg-transparent border-0 text-[12px] font-semibold ink-primary focus:outline-none"
                  />
                </span>
              </label>
              <label className="min-w-0">
                <span className="block text-[10.5px] font-medium ink-muted mb-1">Max</span>
                <span className="subtle-glass flex items-center h-[36px] rounded-full px-3">
                  <span className="text-[11px] ink-muted mr-1">₹</span>
                  <input
                    id="price-max-input"
                    type="number"
                    min={0}
                    max={200000}
                    step={500}
                    value={draftMax}
                    onChange={(e) => setDraftMax(e.target.value)}
                    onBlur={commitPriceBounds}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitPriceBounds();
                    }}
                    className="w-full min-w-0 bg-transparent border-0 text-[12px] font-semibold ink-primary focus:outline-none"
                  />
                </span>
              </label>
            </div>
          </div>

          {/* Stores Filter */}
          <div className="pb-5 mb-5 border-b hairline-border">
            <div className="text-[13px] font-semibold ink-primary mb-2.5">Stores</div>
            <div id="store-filters-list" className="space-y-1.5 text-[13px]">
              {storeOptionsForScope.length === 0 ? (
                <p className="text-[12px] ink-muted">No store filters available.</p>
              ) : (
                storeOptionsForScope.map((store) => {
                  const checked = activeStoreFilters.has(store.key) && Boolean(connectedSources[store.key]);
                  return (
                    <label
                      key={store.key}
                      className="flex items-center gap-2.5 cursor-pointer select-none py-0.5"
                    >
                      <input
                        type="checkbox"
                        className="rounded accent-current"
                        checked={checked}
                        onChange={(e) => toggleStoreFilter(store.key, e.target.checked)}
                      />
                      <span className={checked ? 'font-medium ink-primary' : 'ink-secondary'}>
                        {store.key}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Specifications Filter */}
          <div>
            <label htmlFor="spec-filter" className="block text-[13px] font-semibold ink-primary mb-2.5">
              Specifications
            </label>
            <select
              id="spec-filter"
              value={specOptions.includes(selectedSpec) ? selectedSpec : 'All specifications'}
              onChange={(e) => setSelectedSpec(e.target.value || 'All specifications')}
              className="w-full h-[38px] rounded-full subtle-glass px-3.5 text-[12.5px] font-medium ink-primary focus:outline-none"
            >
              <option value="All specifications">All specifications</option>
              {specOptions.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
                </option>
              ))}
            </select>
          </div>

          {/* Mini Cart Summary */}
          {cartStats.totalUnits > 0 && (
            <div id="sidebar-cart-summary" className="mt-6 pt-5 border-t hairline-border">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[12.5px] font-semibold ink-primary">Universal Cart</span>
                <span id="sidebar-cart-qty" className="text-[12px] font-medium ink-secondary">
                  {cartStats.totalUnits} {cartStats.totalUnits === 1 ? 'item' : 'items'}
                </span>
              </div>
              <Link href="/cart" className="btn-dark-pill w-full h-[38px] text-[12.5px] no-underline">
                <span>Open Cart</span>
                <span>→</span>
              </Link>
            </div>
          )}
        </aside>

        {/* Right Search Results Grid */}
        <section className="flex-1 min-w-0 w-full">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <div>
              <h1
                id="results-heading"
                className="text-[22px] font-bold ink-primary tracking-[-0.02em]"
              >
                {rawQuery ? `Results for “${rawQuery}”` : activeShoppingCategory}
              </h1>
              <p id="results-subtext" className="text-[13px] ink-secondary font-normal mt-0.5">
                {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'product' : 'products'} · {activeShoppingCategory}
              </p>
            </div>

            {/* Sort Pill Dropdown */}
            <div className="relative" id="sort-dropdown-wrapper" data-dropdown-zone="sort">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveDropdown(isSortOpen ? 'none' : 'sort');
                }}
                className="btn-light-pill h-[38px] px-4 text-[13px] flex items-center gap-1.5"
              >
                <span className="ink-secondary font-normal">Sort:</span>
                <span id="sort-label" className="font-semibold ink-primary">
                  {activeSortLabel}
                </span>
                <svg
                  id="sort-chevron"
                  className={`w-3.5 h-3.5 ink-secondary transition-transform duration-200 ${
                    isSortOpen ? 'rotate-180' : ''
                  }`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
                </svg>
              </button>

              {isSortOpen && (
                <div
                  id="sort-dropdown-menu"
                  onClick={(e) => e.stopPropagation()}
                  className="dropdown-popover absolute right-0 mt-2 w-[225px] rounded-[22px] liquid-glass-strong p-1.5 z-40 text-left"
                >
                  {SORT_OPTIONS.map((opt) => {
                    const active = opt.mode === currentSortMode;
                    return (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => {
                          setSortMode(opt.mode);
                          setActiveDropdown('none');
                        }}
                        data-sort={opt.mode}
                        className={`sort-opt-btn w-full px-3.5 py-2 rounded-full text-[13px] flex items-center justify-between transition cursor-pointer ${
                          active
                            ? 'font-semibold ink-primary subtle-glass'
                            : 'font-medium ink-secondary'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {active && <span className="sort-check font-semibold">✓</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {(resultsError || catalogError) && (
            <RetryErrorBanner
              message={resultsError || catalogError || 'Unable to load search results.'}
              onRetry={() => void retrySearch()}
            />
          )}

          {isLoadingResults || isCatalogLoading ? (
            <ResultsGridSkeleton count={8} />
          ) : (
          <div
            id="products-grid"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
          >
            {filteredProducts.length === 0 ? (
              <div className="col-span-full liquid-glass rounded-[24px] p-10 text-center">
                <h3 className="text-[17px] font-bold ink-primary">No matching products found</h3>
                <p className="text-[13px] ink-secondary mt-1 mb-5 max-w-[480px] mx-auto">
                  Try adjusting your filters or search directly on a connected retailer below.
                </p>
                {rawQuery && (
                  <div className="flex flex-wrap justify-center gap-2 mb-5">
                    {retailersConfig.slice(0, 6).map((store) => (
                      <button
                        key={store.key}
                        type="button"
                        onClick={() => openExternalStoreSearch(store.key, rawQuery)}
                        className="btn-light-pill h-[38px] px-4 text-[12px] font-medium"
                      >
                        Search {store.key} ↗
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="btn-dark-pill h-[38px] px-5 text-[12.5px]"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredProducts.map((p) => {
                const liked = wishlist.has(p.id);
                const qty = cart[p.id] || 0;
                const allOutOfStock = p._offers.length > 0 && p._offers.every((o) => !o.inStock);
                return (
                  <article
                    key={p.id}
                    onClick={(e) => openProductModal(p.id, e.currentTarget)}
                    className={`liquid-glass liquid-glass-interactive rounded-[24px] p-4 flex flex-col justify-between cursor-pointer group min-w-0 ${
                      allOutOfStock ? 'opacity-80' : ''
                    }`}
                  >
                    <div>
                      <div className="relative subtle-glass rounded-[18px] h-[176px] flex items-center justify-center overflow-hidden p-2">
                        <ProductArtwork
                          product={p}
                          className="w-[144px] h-[144px] transition-transform duration-300 group-hover:scale-105"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWishlist(p.id);
                          }}
                          className="absolute top-3 right-3 w-8 h-8 rounded-full liquid-glass flex items-center justify-center ink-primary hover:text-rose-500 transition cursor-pointer"
                          aria-label="Save product"
                        >
                          <svg
                            className="w-4 h-4"
                            fill={liked ? '#f43f5e' : 'none'}
                            stroke={liked ? '#f43f5e' : 'currentColor'}
                            strokeWidth={1.9}
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M12 20.5s-7-4.35-7-9.5a4 4 0 017-2.6A4 4 0 0119 11c0 5.15-7 9.5-7 9.5z"
                            />
                          </svg>
                        </button>
                        <span className="absolute bottom-3 left-3 liquid-glass rounded-full px-3 py-1 text-[11px] font-medium ink-primary">
                          {allOutOfStock
                            ? 'Out of stock'
                            : `${p._offers.length} ${p._offers.length === 1 ? 'store' : 'stores'}`}
                        </span>
                      </div>

                      <div className="mt-3.5 px-1">
                        <h3 className="text-[15px] font-semibold ink-primary leading-snug truncate">
                          {p.name}
                        </h3>
                        <p className="text-[12px] ink-secondary font-normal mt-0.5 truncate">
                          {p.variant}
                        </p>
                        <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
                          <span
                            className={`text-[19px] font-bold tracking-[-0.02em] ${
                              allOutOfStock ? 'ink-muted' : 'ink-primary'
                            }`}
                          >
                            {formatINR(p._minPrice)}
                          </span>
                          {p._maxPrice > p._minPrice && (
                            <span className="text-[12px] ink-muted">– {formatINR(p._maxPrice)}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {qty === 0 ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateCartQuantity(p.id, 1);
                        }}
                        className="btn-light-pill w-full h-[38px] text-[13px] font-semibold mt-3.5"
                      >
                        + Add to Cart
                      </button>
                    ) : (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="qty-stepper-pill w-full h-[38px] mt-3.5"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateCartQuantity(p.id, -1);
                          }}
                          className="qty-stepper-btn"
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>
                        <span className="text-[12.5px] font-semibold px-2">{qty} in cart</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateCartQuantity(p.id, 1);
                          }}
                          className="qty-stepper-btn"
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function ResultsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-8 pb-14">
          <div className="liquid-glass rounded-[24px] p-10 text-center ink-secondary text-[14px]">
            Loading results…
          </div>
        </main>
      }
    >
      <ResultsContent />
    </Suspense>
  );
}

