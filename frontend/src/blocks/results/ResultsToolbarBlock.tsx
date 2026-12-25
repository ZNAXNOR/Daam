'use client';

import { useDaam, type SortMode } from '@/context/DaamContext';

const SORT_OPTIONS: readonly { mode: SortMode; label: string }[] = [
  { mode: 'price-asc', label: 'Lowest price first' },
  { mode: 'price-desc', label: 'Highest price first' },
  { mode: 'stores-desc', label: 'Most stores available' },
  { mode: 'name-asc', label: 'Name: A to Z' },
];

/**
 * Results heading, match count, and sort dropdown pill popover.
 */
export function ResultsToolbarBlock() {
  const {
    activeDropdown,
    setActiveDropdown,
    activeShoppingCategory,
    activeSearchQuery,
    currentSortMode,
    setSortMode,
    filteredProducts,
  } = useDaam();

  const isSortOpen = activeDropdown === 'sort';
  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.mode === currentSortMode)?.label ?? 'Lowest price first';
  const rawQuery = activeSearchQuery.trim();

  return (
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
            aria-hidden="true"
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
  );
}
