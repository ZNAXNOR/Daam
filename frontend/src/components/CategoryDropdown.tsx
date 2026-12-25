'use client';

import type { ShoppingCategory } from '@/lib/api';

export interface CategoryDropdownMenuProps {
  categories: readonly ShoppingCategory[];
  activeCategory: ShoppingCategory;
  onSelect: (category: ShoppingCategory) => void;
  variant: 'hero' | 'compact';
  menuId: string;
}

/**
 * Popover menu listing selectable shopping categories.
 * Exported separately so `SearchBar` can mount it outside `.search-shell`'s backdrop-filter context.
 */
export function CategoryDropdownMenu({
  categories,
  activeCategory,
  onSelect,
  variant,
  menuId,
}: CategoryDropdownMenuProps) {
  const positionClass =
    variant === 'hero'
      ? 'dropdown-popover-left absolute left-0 top-[72px] w-[236px] rounded-[22px] liquid-glass-strong p-1.5 text-left'
      : 'dropdown-popover-left absolute left-0 top-[50px] w-[225px] rounded-[22px] liquid-glass-strong p-1.5 text-left';

  return (
    <div id={menuId} onClick={(e) => e.stopPropagation()} className={positionClass}>
      {categories.map((cat) => {
        const active = activeCategory === cat;
        return (
          <button
            key={cat}
            type="button"
            onClick={() => onSelect(cat)}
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
  );
}

export interface CategoryDropdownProps {
  categories: readonly ShoppingCategory[];
  activeCategory: ShoppingCategory;
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (category: ShoppingCategory) => void;
  variant: 'hero' | 'compact';
  wrapperId: string;
  menuId: string;
  /** When true, only the trigger renders; mount `<CategoryDropdownMenu />` as a sibling to avoid backdrop-filter traps. */
  hideMenu?: boolean;
  dropdownZone?: string;
}

/**
 * Reusable shopping category selector button + optional popover menu.
 * Toggles on `pointerdown` (button 0) so parent transforms never cancel the first click.
 */
export function CategoryDropdown({
  categories,
  activeCategory,
  isOpen,
  onToggle,
  onSelect,
  variant,
  wrapperId,
  menuId,
  hideMenu = false,
  dropdownZone,
}: CategoryDropdownProps) {
  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onToggle();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onToggle();
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Pointer presses already toggled on pointerdown; only handle synthetic/AT clicks.
    if (e.detail !== 0) return;
    e.stopPropagation();
    onToggle();
  };

  if (variant === 'hero') {
    return (
      <div
        id={wrapperId}
        data-dropdown-zone={dropdownZone}
        className={`relative shrink-0 h-full flex items-center pr-3.5 sm:pr-4 border-r hairline-border ${
          isOpen ? 'category-open' : ''
        }`}
      >
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onKeyDown={handleKeyDown}
          onClick={handleClick}
          aria-haspopup="true"
          aria-expanded={isOpen}
          className="flex items-center gap-2 text-[13.5px] font-medium ink-primary hover:opacity-75 transition cursor-pointer"
        >
          <svg
            className="w-4 h-4 ink-primary shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3L3 8l9 5 9-5-9-5z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 12.5l9 5 9-5" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l9 5 9-5" />
          </svg>
          <span className="category-label whitespace-nowrap">{activeCategory}</span>
          <svg
            className="w-3.5 h-3.5 ink-secondary shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
          </svg>
        </button>

        {!hideMenu && isOpen && (
          <CategoryDropdownMenu
            categories={categories}
            activeCategory={activeCategory}
            onSelect={onSelect}
            variant="hero"
            menuId={menuId}
          />
        )}
      </div>
    );
  }

  return (
    <div
      id={wrapperId}
      data-dropdown-zone={dropdownZone}
      className={`relative shrink-0 h-full flex items-center pr-2.5 sm:pr-3 border-r hairline-border ${
        isOpen ? 'category-open' : ''
      }`}
    >
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onKeyDown={handleKeyDown}
        onClick={handleClick}
        aria-haspopup="true"
        aria-expanded={isOpen}
        className="flex items-center gap-1.5 text-[12.5px] font-medium ink-primary hover:opacity-75 transition cursor-pointer"
      >
        <span className="category-label whitespace-nowrap">{activeCategory}</span>
        <svg
          className="w-3.5 h-3.5 ink-secondary shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {!hideMenu && isOpen && (
        <CategoryDropdownMenu
          categories={categories}
          activeCategory={activeCategory}
          onSelect={onSelect}
          variant="compact"
          menuId={menuId}
        />
      )}
    </div>
  );
}
