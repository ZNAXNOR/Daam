'use client';

import React, { useMemo, useRef } from 'react';
import { categories, retailersConfig } from '@/lib/api';
import { POPULAR_SEARCH_CHIPS } from '@/lib/config';
import { formatINR, normaliseSearchText, productMatchesCategory, productSearchHaystack } from '@/lib/format';
import { useDaam } from '@/context/DaamContext';

function triggerEmptyShake(formEl: HTMLFormElement | null, inputEl: HTMLInputElement | null) {
  if (inputEl) inputEl.focus();
  if (!formEl) return;
  formEl.classList.remove('search-shake');
  void formEl.offsetWidth;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion && typeof formEl.animate === 'function') {
    formEl.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-6px)' },
        { transform: 'translateX(6px)' },
        { transform: 'translateX(-4px)' },
        { transform: 'translateX(4px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 360, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' },
    );
  } else if (!reduceMotion) {
    requestAnimationFrame(() => formEl.classList.add('search-shake'));
  }
}

export default function HomePage() {
  const {
    activeDropdown,
    setActiveDropdown,
    activeShoppingCategory,
    selectShoppingCategory,
    activeSearchQuery,
    setActiveSearchQuery,
    executeSearch,
    catalogProducts,
  } = useDaam();

  const heroFormRef = useRef<HTMLFormElement>(null);
  const heroInputRef = useRef<HTMLInputElement>(null);

  const isCatOpen = activeDropdown === 'hero-category';
  const trimmedQuery = activeSearchQuery.trim();
  const showSuggestions = activeDropdown === 'hero-suggestions' && trimmedQuery.length > 0;
  const dropdownActive = isCatOpen || showSuggestions;

  const suggestions = useMemo(() => {
    if (!trimmedQuery) return [];
    const q = normaliseSearchText(trimmedQuery);
    return catalogProducts
      .filter(
        (p) =>
          productMatchesCategory(p, activeShoppingCategory, retailersConfig) &&
          productSearchHaystack(p).includes(q),
      )
      .slice(0, 5);
  }, [activeShoppingCategory, catalogProducts, trimmedQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedQuery) {
      triggerEmptyShake(heroFormRef.current, heroInputRef.current);
      return;
    }
    executeSearch(trimmedQuery);
  };

  return (
    <main
      id="view-home"
      className="view-section flex-1 flex flex-col items-center justify-center px-5 sm:px-6 pb-20 pt-8"
    >
      <div className="w-full max-w-[740px] text-center flex flex-col items-center">
        <h1 className="text-[42px] sm:text-[56px] font-bold tracking-[-0.035em] ink-primary leading-[1.06] mb-4">
          What are you <span className="ink-muted">looking for?</span>
        </h1>

        <p className="text-[16px] sm:text-[17px] ink-secondary font-normal mb-9">
          Search once. Compare across stores. Buy smarter.
        </p>

        {/* Liquid Glass Pill Search Bar (Popovers sit directly inside container to prevent backdrop-filter stacking trap) */}
        <div
          id="hero-search-container"
          data-dropdown-zone="hero-search"
          className={`relative w-full max-w-[680px] ${dropdownActive ? 'dropdown-active' : ''}`}
        >
          <form
            ref={heroFormRef}
            id="hero-search-form"
            onSubmit={handleSubmit}
            className="search-shell w-full h-[60px] sm:h-[64px] flex items-center pl-4 sm:pl-5 pr-2"
          >
            <div
              id="hero-category-wrapper"
              className={`relative shrink-0 h-full flex items-center pr-3.5 sm:pr-4 border-r hairline-border ${
                isCatOpen ? 'category-open' : ''
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveDropdown(isCatOpen ? 'none' : 'hero-category');
                }}
                aria-haspopup="true"
                aria-expanded={isCatOpen}
                className="flex items-center gap-2 text-[13.5px] font-medium ink-primary hover:opacity-75 transition cursor-pointer"
              >
                <svg
                  className="w-4 h-4 ink-primary shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.9}
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 3L3 8l9 5 9-5-9-5z"
                  />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 12.5l9 5 9-5" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l9 5 9-5" />
                </svg>
                <span className="category-label whitespace-nowrap">{activeShoppingCategory}</span>
                <svg
                  className="w-3.5 h-3.5 ink-secondary shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
                </svg>
              </button>
            </div>

            <input
              ref={heroInputRef}
              id="hero-search-input"
              type="text"
              value={activeSearchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setActiveSearchQuery(val);
                setActiveDropdown(val.trim() ? 'hero-suggestions' : 'none');
              }}
              onFocus={() => {
                if (activeSearchQuery.trim()) setActiveDropdown('hero-suggestions');
              }}
              autoComplete="off"
              className="daam-search-input w-full px-4 text-[15px] placeholder-[#868a96] font-normal"
              placeholder="Search products, brands or anything you need..."
            />

            <button
              type="submit"
              className="btn-dark-pill w-[46px] h-[46px] shrink-0 !p-0"
              title="Search across stores"
              aria-label="Search"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.1}
                viewBox="0 0 24 24"
              >
                <circle cx="11" cy="11" r="6.5" />
                <path strokeLinecap="round" d="M19.5 19.5l-3.8-3.8" />
              </svg>
            </button>
          </form>

          {/* Category Popover */}
          {isCatOpen && (
            <div
              id="hero-category-menu"
              onClick={(e) => e.stopPropagation()}
              className="dropdown-popover-left absolute left-0 top-[72px] w-[236px] rounded-[22px] liquid-glass-strong p-1.5 text-left"
            >
              {categories.map((cat) => {
                const active = activeShoppingCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      selectShoppingCategory(cat, false);
                      heroInputRef.current?.focus();
                    }}
                    className={`w-full flex items-center justify-between text-left px-3.5 py-2 rounded-full transition cursor-pointer ${
                      active
                        ? 'subtle-glass font-semibold ink-primary'
                        : 'ink-secondary font-medium hover:opacity-80'
                    }`}
                  >
                    <span className="text-[13px]">{cat}</span>
                    {active && <span className="text-[12px] font-semibold">✓</span>}
                  </button>
                );
              })}
            </div>
          )}

          {/* Live Autocomplete Dropdown */}
          {showSuggestions && (
            <div
              id="hero-search-suggestions"
              onClick={(e) => e.stopPropagation()}
              className="dropdown-popover-left absolute left-0 right-0 top-[72px] liquid-glass-strong rounded-[24px] p-2 text-left"
            >
              {suggestions.length > 0 ? (
                suggestions.map((p) => {
                  const prices = Object.values(p.storePriceMap);
                  const minPrice = prices.length ? formatINR(Math.min(...prices)) : '';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => executeSearch(p.name)}
                      className="w-full px-4 py-2.5 rounded-full flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 transition text-left cursor-pointer"
                    >
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-semibold ink-primary truncate">
                          {p.name}
                        </span>
                        <span className="block text-[11.5px] ink-secondary truncate">
                          {p.variant}
                        </span>
                      </span>
                      <span className="text-[12.5px] font-semibold ink-primary shrink-0 ml-3">
                        {minPrice}
                      </span>
                    </button>
                  );
                })
              ) : (
                <div className="px-4 py-2.5 text-[12.5px] ink-secondary">
                  Press Enter to search across stores for “{trimmedQuery}”
                </div>
              )}

              <button
                type="button"
                onClick={() => executeSearch(trimmedQuery)}
                className="w-full px-4 py-2.5 rounded-full flex items-center justify-between border-t hairline-border mt-1 pt-2.5 text-left hover:opacity-80 transition cursor-pointer"
              >
                <span className="text-[13px] font-semibold ink-primary">
                  Search all stores for “{trimmedQuery}”
                </span>
                <span className="text-[13px] ink-secondary">→</span>
              </button>
            </div>
          )}
        </div>

        {/* Quick Search Chips */}
        <div
          id="hero-popular-chips"
          className="flex flex-wrap items-center justify-center gap-2 mt-5"
        >
          <span className="text-[12px] font-medium ink-muted mr-1">Popular:</span>
          {POPULAR_SEARCH_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => executeSearch(chip)}
              className="btn-light-pill h-[32px] px-3.5 text-[12px]"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}

