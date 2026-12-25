'use client';

import React, { useRef } from 'react';
import type { Product, ShoppingCategory } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { triggerEmptyShake } from '@/lib/ui';
import { CategoryDropdown, CategoryDropdownMenu } from './CategoryDropdown';

export interface SearchBarProps {
  variant: 'hero' | 'compact';
  query: string;
  onQueryChange: (value: string) => void;
  onSubmit: (query: string) => void;
  onClear?: () => void;
  categories: readonly ShoppingCategory[];
  activeCategory: ShoppingCategory;
  isCategoryOpen: boolean;
  onToggleCategory: () => void;
  onSelectCategory: (category: ShoppingCategory) => void;
  suggestions?: readonly Product[];
  showSuggestions?: boolean;
  onSelectSuggestion?: (product: Product) => void;
  onFocusInput?: () => void;
  onPointerDownContainer?: () => void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  placeholder?: string;
}

/**
 * Reusable Liquid Glass pill search bar (`hero` for home, `compact` for header toolbar).
 * Both variants embed `CategoryDropdown` inside the left side of the pill while mounting
 * popover menus as siblings outside `.search-shell` to prevent nested backdrop-root clipping.
 */
export function SearchBar({
  variant,
  query,
  onQueryChange,
  onSubmit,
  onClear,
  categories,
  activeCategory,
  isCategoryOpen,
  onToggleCategory,
  onSelectCategory,
  suggestions = [],
  showSuggestions = false,
  onSelectSuggestion,
  onFocusInput,
  onPointerDownContainer,
  containerRef,
  placeholder,
}: SearchBarProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const trimmedQuery = query.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedQuery) {
      triggerEmptyShake(formRef.current, inputRef.current);
      return;
    }
    onSubmit(trimmedQuery);
  };

  if (variant === 'hero') {
    const suggestionsVisible = showSuggestions && trimmedQuery.length > 0;
    const dropdownActive = isCategoryOpen || suggestionsVisible;

    return (
      /* Popovers sit directly inside #hero-search-container to avoid the backdrop-filter stacking trap. */
      <div
        ref={containerRef}
        id="hero-search-container"
        data-dropdown-zone="hero-search"
        onPointerDown={onPointerDownContainer}
        className={`relative w-full max-w-[680px] ${dropdownActive ? 'dropdown-active' : ''}`}
      >
        <form
          ref={formRef}
          id="hero-search-form"
          onSubmit={handleSubmit}
          className="search-shell w-full h-[60px] sm:h-[64px] flex items-center pl-4 sm:pl-5 pr-2"
        >
          <CategoryDropdown
            variant="hero"
            categories={categories}
            activeCategory={activeCategory}
            isOpen={isCategoryOpen}
            onToggle={onToggleCategory}
            onSelect={(cat) => {
              onSelectCategory(cat);
              inputRef.current?.focus();
            }}
            wrapperId="hero-category-wrapper"
            menuId="hero-category-menu"
            hideMenu
          />

          <input
            ref={inputRef}
            id="hero-search-input"
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onFocus={onFocusInput}
            autoComplete="off"
            className="daam-search-input w-full px-4 text-[15px] placeholder-[var(--ink-muted)] font-normal"
            placeholder={placeholder ?? 'Search products, brands or anything you need...'}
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
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path strokeLinecap="round" d="M19.5 19.5l-3.8-3.8" />
            </svg>
          </button>
        </form>

        {isCategoryOpen && (
          <CategoryDropdownMenu
            categories={categories}
            activeCategory={activeCategory}
            onSelect={(cat) => {
              onSelectCategory(cat);
              inputRef.current?.focus();
            }}
            variant="hero"
            menuId="hero-category-menu"
          />
        )}

        {suggestionsVisible && (
          <div
            id="hero-search-suggestions"
            onClick={(e) => e.stopPropagation()}
            className="dropdown-popover-left absolute left-0 right-0 top-[72px] liquid-glass-strong rounded-[22px] flex flex-col overflow-hidden text-left"
          >
            <div className="max-h-[min(36vh,276px)] overflow-y-auto overscroll-contain p-2 space-y-0.5">
              {suggestions.length > 0 ? (
                suggestions.map((p) => {
                  const prices = Object.values(p.storePriceMap);
                  const minPrice = prices.length ? formatINR(Math.min(...prices)) : '';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        if (onSelectSuggestion) onSelectSuggestion(p);
                        else onSubmit(p.name);
                      }}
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
            </div>

            <button
              type="button"
              onClick={() => onSubmit(trimmedQuery)}
              style={{ background: 'var(--popover-surface)' }}
              className="shrink-0 w-full border-t hairline-border px-4 py-3 text-left flex items-center justify-between hover:opacity-80 transition cursor-pointer"
            >
              <span className="text-[13px] font-semibold ink-primary truncate pr-3">
                Search all stores for “{trimmedQuery}”
              </span>
              <span className="text-[13px] ink-secondary shrink-0">→</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      id="nav-compact-search"
      data-dropdown-zone="header-category"
      className="relative flex-1 max-w-[440px] min-w-[240px]"
    >
      <form
        ref={formRef}
        id="header-search-form"
        onSubmit={handleSubmit}
        className="search-shell h-[42px] w-full pl-3.5 pr-3 flex items-center gap-2.5"
      >
        <CategoryDropdown
          variant="compact"
          categories={categories}
          activeCategory={activeCategory}
          isOpen={isCategoryOpen}
          onToggle={onToggleCategory}
          onSelect={(cat) => {
            onSelectCategory(cat);
            inputRef.current?.focus();
          }}
          wrapperId="header-category-wrapper"
          menuId="header-category-menu"
          hideMenu
        />

        <div className="flex items-center gap-2 flex-1 min-w-0">
          <svg
            className="w-4 h-4 ink-secondary shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path strokeLinecap="round" d="M19.5 19.5l-3.8-3.8" />
          </svg>
          <input
            ref={inputRef}
            id="header-search-input"
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onFocus={onFocusInput}
            className="daam-search-input w-full min-w-0 text-[13.5px] font-medium placeholder-[var(--ink-muted)] truncate"
            placeholder={placeholder ?? 'Search products, brands...'}
          />
        </div>

        {trimmedQuery.length > 0 && onClear && (
          <button
            type="button"
            id="header-clear-search"
            onClick={onClear}
            className="text-[12px] font-medium ink-muted hover:opacity-75 px-1 cursor-pointer shrink-0"
            aria-label="Clear search"
          >
            ✕
          </button>
        )}
      </form>

      {isCategoryOpen && (
        <CategoryDropdownMenu
          categories={categories}
          activeCategory={activeCategory}
          onSelect={(cat) => {
            onSelectCategory(cat);
            inputRef.current?.focus();
          }}
          variant="compact"
          menuId="header-category-menu"
        />
      )}
    </div>
  );
}
