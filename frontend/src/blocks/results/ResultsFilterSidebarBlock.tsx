'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useDaam } from '@/context/DaamContext';

/**
 * Results left sidebar with brand checkboxes, min/max price range, stores,
 * specifications selector, and mini Universal Cart summary.
 */
export function ResultsFilterSidebarBlock() {
  const {
    scopeProducts,
    storeOptionsForScope,
    selectedBrands,
    activeStoreFilters,
    connectedSources,
    selectedSpec,
    minPriceFilter,
    maxPriceFilter,
    toggleBrandFilter,
    toggleStoreFilter,
    updatePriceBounds,
    setSelectedSpec,
    resetAllFilters,
    cartStats,
  } = useDaam();

  const [draftMin, setDraftMin] = useState(String(minPriceFilter));
  const [draftMax, setDraftMax] = useState(String(maxPriceFilter));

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

  const specOptions = useMemo(
    () =>
      [...new Set(scopeProducts.flatMap((p) => p.specifications))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [scopeProducts],
  );

  const commitPriceBounds = () => {
    updatePriceBounds(Number(draftMin || 0), Number(draftMax || 150000));
  };

  return (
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
              const checked =
                activeStoreFilters.has(store.key) && Boolean(connectedSources[store.key]);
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
  );
}
