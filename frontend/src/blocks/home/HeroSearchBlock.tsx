'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { categories, productsData, retailersConfig } from '@/lib/api';
import { POPULAR_SEARCH_CHIPS } from '@/lib/config';
import {
  normaliseSearchText,
  productMatchesCategory,
  productSearchHaystack,
} from '@/lib/format';
import { useDaam } from '@/context/DaamContext';
import { SearchBar } from '@/components/SearchBar';

/**
 * Home hero search section composing the `hero` `SearchBar`, bounce-free slide-up
 * focus mode, and popular chips. `HomeWaveBackdrop` mounts as a viewport-fixed sibling on `/`.
 */
export function HeroSearchBlock() {
  const {
    activeDropdown,
    setActiveDropdown,
    activeShoppingCategory,
    selectShoppingCategory,
    activeSearchQuery,
    setActiveSearchQuery,
    executeSearch,
  } = useDaam();

  const heroZoneRef = useRef<HTMLDivElement>(null);
  const [isSearchElevated, setIsSearchElevated] = useState(false);

  const isCatOpen = activeDropdown === 'hero-category';
  const trimmedQuery = activeSearchQuery.trim();
  const showSuggestions = activeDropdown === 'hero-suggestions' && trimmedQuery.length > 0;
  const isDropdownOpen = isCatOpen || showSuggestions;

  // Elevate whenever category or suggestions dropdown is opened programmatically.
  useEffect(() => {
    if (isDropdownOpen) {
      setIsSearchElevated(true);
    }
  }, [isDropdownOpen]);

  // Only exit elevated mode on pointerdown strictly outside #hero-search-container or Escape.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (heroZoneRef.current && target && heroZoneRef.current.contains(target)) {
        return;
      }
      setIsSearchElevated(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSearchElevated(false);
        const inputEl = document.getElementById('hero-search-input');
        if (document.activeElement === inputEl && inputEl instanceof HTMLInputElement) {
          inputEl.blur();
        }
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const suggestions = useMemo(() => {
    if (!trimmedQuery) return [];
    const q = normaliseSearchText(trimmedQuery);
    return productsData
      .filter(
        (p) =>
          productMatchesCategory(p, activeShoppingCategory, retailersConfig) &&
          productSearchHaystack(p).includes(q),
      )
      .slice(0, 8);
  }, [activeShoppingCategory, trimmedQuery]);

  return (
    <div
      className={`w-full max-w-[740px] text-center flex flex-col items-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isSearchElevated ? '-translate-y-10 sm:-translate-y-16' : 'translate-y-0'
      }`}
    >
      <div
        className={`transition-all duration-300 origin-bottom ${
          isSearchElevated ? 'scale-[0.92] opacity-65' : 'scale-100 opacity-100'
        }`}
      >
        <h1 className="text-[42px] sm:text-[56px] font-bold tracking-[-0.035em] ink-primary leading-[1.06] mb-4">
          What are you <span className="ink-muted">looking for?</span>
        </h1>

        <p className="text-[16px] sm:text-[17px] ink-secondary font-normal mb-9">
          Search once. Compare across stores. Buy smarter.
        </p>
      </div>

      <SearchBar
        variant="hero"
        containerRef={heroZoneRef}
        onPointerDownContainer={() => setIsSearchElevated(true)}
        query={activeSearchQuery}
        onQueryChange={(val) => {
          setIsSearchElevated(true);
          setActiveSearchQuery(val);
          setActiveDropdown(val.trim() ? 'hero-suggestions' : 'none');
        }}
        onSubmit={(q) => {
          setIsSearchElevated(false);
          executeSearch(q);
        }}
        categories={categories}
        activeCategory={activeShoppingCategory}
        isCategoryOpen={isCatOpen}
        onToggleCategory={() => {
          setIsSearchElevated(true);
          setActiveDropdown(isCatOpen ? 'none' : 'hero-category');
        }}
        onSelectCategory={(cat) => {
          selectShoppingCategory(cat, false);
          setIsSearchElevated(true);
        }}
        suggestions={suggestions}
        showSuggestions={showSuggestions}
        onSelectSuggestion={(p) => {
          setIsSearchElevated(false);
          executeSearch(p.name);
        }}
        onFocusInput={() => {
          setIsSearchElevated(true);
          if (activeSearchQuery.trim()) setActiveDropdown('hero-suggestions');
        }}
      />

      {/* Quick Search Chips (fade smoothly while dropdown or suggestions are open) */}
      <div
        id="hero-popular-chips"
        className={`flex flex-wrap items-center justify-center gap-2 mt-5 transition-opacity duration-200 ${
          isDropdownOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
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
  );
}
