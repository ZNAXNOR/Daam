'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { categories } from '@/lib/api';
import { useDaam } from '@/context/DaamContext';
import { BrandLockup } from './BrandLockup';
import { LocationDropdown } from './LocationDropdown';
import { ProfileAvatar } from './ProfileAvatar';
import { SearchBar } from './SearchBar';

const COMPACT_SEARCH_ROUTES = new Set([
  '/results',
  '/cart',
  '/profile',
  '/about',
  '/data',
  '/privacy',
]);

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    activeDropdown,
    setActiveDropdown,
    closeAllDropdowns,
    activeShoppingCategory,
    selectShoppingCategory,
    activeSearchQuery,
    executeSearch,
    handleLiveSearchInput,
    clearSearchQuery,
    cartStats,
    cartPulseTick,
    profile,
    locations,
    locIndex,
    activeLocation,
    selectSavedLocation,
    removeAddress,
    autoLocationEnabled,
    autoLocationStatus,
    toggleAutoLocationPreference,
    openAddressModal,
  } = useDaam();

  const badgeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (cartPulseTick === 0) return;
    const badgeEl = badgeRef.current;
    if (!badgeEl) return;
    badgeEl.classList.remove('badge-pulse');
    void badgeEl.offsetWidth;
    badgeEl.classList.add('badge-pulse');
  }, [cartPulseTick]);

  const showCompactSearch = COMPACT_SEARCH_ROUTES.has(pathname);
  const isProfile = pathname === '/profile';
  const isCart = pathname === '/cart';

  const handleInfoToggle = (targetPath: '/about' | '/data' | '/privacy') => {
    closeAllDropdowns();
    if (pathname === targetPath) router.push('/');
    else router.push(targetPath);
  };

  const isLocationOpen = activeDropdown === 'location';
  const isHeaderCatOpen = activeDropdown === 'header-category';

  return (
    <header className="sticky top-3 sm:top-4 z-50 w-full max-w-[1380px] mx-auto px-4 sm:px-6 mb-6 sm:mb-7 pointer-events-none">
      {/* Keep overflow-visible and no backdrop-filter on parent so child popovers blur page content cleanly */}
      <div className="pointer-events-auto floating-glass-header w-full rounded-[20px] px-5 sm:px-7 py-3 sm:py-3.5 flex items-center justify-between gap-4 sm:gap-6 overflow-visible">
        <div
          aria-hidden="true"
          className="floating-glass-header-bg absolute inset-0 rounded-[20px] pointer-events-none -z-10"
        />
        {/* Left: Brand Wordmark Lockup + Primary Nav Pills + Unified Compact Search */}
        <div className="flex items-center gap-4 sm:gap-5 min-w-0 flex-1">
          <BrandLockup href="/" onClick={() => closeAllDropdowns()} size="sm" />

          {/* Primary Navigation Pills */}
          <nav
            id="primary-nav-pills"
            className={`${showCompactSearch ? 'hidden 2xl:flex' : 'flex'} items-center gap-2 shrink-0`}
          >
            {(
              [
                { path: '/about', label: 'About' },
                { path: '/data', label: 'Data' },
                { path: '/privacy', label: 'Privacy' },
              ] as const
            ).map((item) => {
              const isActive = pathname === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleInfoToggle(item.path)}
                  data-nav-view={item.path.slice(1)}
                  className={`top-nav-pill ${isActive ? 'btn-dark-pill' : 'btn-light-pill'} h-[34px] px-3.5 text-[12.5px]`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Compact Search Bar (Shown across app pages except Home) */}
          {showCompactSearch && (
            <SearchBar
              variant="compact"
              query={activeSearchQuery}
              onQueryChange={handleLiveSearchInput}
              onSubmit={executeSearch}
              onClear={clearSearchQuery}
              categories={categories}
              activeCategory={activeShoppingCategory}
              isCategoryOpen={isHeaderCatOpen}
              onToggleCategory={() =>
                setActiveDropdown(isHeaderCatOpen ? 'none' : 'header-category')
              }
              onSelectCategory={(cat) => selectShoppingCategory(cat, pathname === '/results')}
            />
          )}
        </div>

        {/* Right: Contextual Controls (Location, Cart, Theme, Profile) */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {!isProfile && (
            <LocationDropdown
              isOpen={isLocationOpen}
              onToggle={() => setActiveDropdown(isLocationOpen ? 'none' : 'location')}
              onClose={closeAllDropdowns}
              locations={locations}
              activeIndex={locIndex}
              activeLocation={activeLocation}
              onSelectLocation={selectSavedLocation}
              onEditLocation={(idx, triggerEl) => openAddressModal('edit', idx, triggerEl)}
              onRemoveLocation={removeAddress}
              onAddLocation={(triggerEl) => openAddressModal('add', null, triggerEl)}
              autoLocationEnabled={autoLocationEnabled}
              autoLocationStatus={autoLocationStatus}
              onToggleAutoLocation={toggleAutoLocationPreference}
            />
          )}

          {/* Cart Pill Button (Hidden inside Cart views) */}
          {!isCart && (
            <Link
              id="header-cart-btn"
              href="/cart"
              onClick={() => closeAllDropdowns()}
              className="btn-light-pill relative w-10 h-10 !p-0"
              title="Open Universal Cart"
              aria-label="Open Universal Cart"
            >
              <svg
                className="w-[19px] h-[19px]"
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
              <span
                ref={badgeRef}
                id="nav-cart-badge"
                className="absolute -top-1.5 -right-1.5 min-w-[19px] h-[19px] px-1 rounded-full btn-dark-pill !text-[10.5px] font-semibold flex items-center justify-center"
              >
                {cartStats.totalUnits}
              </span>
            </Link>
          )}

          {/* Theme Brightness Inversion Toggle */}
          <button
            id="theme-toggle"
            type="button"
            onClick={toggleTheme}
            className="btn-light-pill w-10 h-10 !p-0"
            title="Switch light / dark theme"
            aria-label="Switch light or dark theme"
          >
            <svg
              id="theme-toggle-icon"
              className="w-[18px] h-[18px]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.85}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {theme === 'dark' ? (
                <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
                </>
              ) : (
                <path d="M20.2 15.1A8.4 8.4 0 0 1 8.9 3.8 8.7 8.7 0 1 0 20.2 15.1Z" />
              )}
            </svg>
          </button>

          {/* Profile Avatar Pill (Hidden when inside Profile view) */}
          {!isProfile && (
            <Link
              id="header-profile-btn"
              href="/profile"
              onClick={() => closeAllDropdowns()}
              className="btn-light-pill relative w-10 h-10 !p-0"
              title="Your Profile"
              aria-label="Open your profile"
            >
              <ProfileAvatar
                avatarDataUrl={profile.avatarDataUrl}
                initials={profile.presetInitials}
                bgColor={profile.presetBg}
                alt="Profile photo"
                size="sm"
              />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
