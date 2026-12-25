'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { DAAM_FEATURES } from '@/lib/features';
import { categories } from '@/lib/api';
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

  const headerFormRef = useRef<HTMLFormElement>(null);
  const headerInputRef = useRef<HTMLInputElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (cartPulseTick === 0) return;
    const badgeEl = badgeRef.current;
    if (!badgeEl) return;
    badgeEl.classList.remove('badge-pulse');
    void badgeEl.offsetWidth;
    badgeEl.classList.add('badge-pulse');
  }, [cartPulseTick]);

  const showCompactSearch = ['/results', '/cart', '/profile'].includes(pathname);
  const isProfile = pathname === '/profile';
  const isCart = pathname === '/cart';

  const handleInfoToggle = (targetPath: '/about' | '/data' | '/privacy') => {
    closeAllDropdowns();
    if (pathname === targetPath) router.push('/search');
    else router.push(targetPath);
  };

  const handleHeaderSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = activeSearchQuery.trim();
    if (!q) {
      triggerEmptyShake(headerFormRef.current, headerInputRef.current);
      return;
    }
    executeSearch(q);
  };

  const isLocationOpen = activeDropdown === 'location';
  const isHeaderCatOpen = activeDropdown === 'header-category';

  return (
    <header className="w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-5 pb-3 flex items-center justify-between gap-4 relative z-50">
      {/* Left: Brand Wordmark Lockup + Sequenced Pills + Compact Search */}
      <div className="flex items-center gap-4 sm:gap-5 min-w-0">
        <Link
          href="/search"
          onClick={() => closeAllDropdowns()}
          className="daam-brand-lockup shrink-0 text-left no-underline"
          title="Daam Search"
        >
          <span className="daam-logo text-[34px] sm:text-[38px]">Daam</span>
          <span className="daam-tagline">
            <span>Your</span>
            <span>shopping</span>
            <span>engine</span>
          </span>
        </Link>

        {/* Primary Navigation Pills */}
        <nav
          id="primary-nav-pills"
          className={`${showCompactSearch ? 'hidden xl:flex' : 'flex'} items-center gap-1.5 ml-0.5`}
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

        {/* Compact Search Bar (Shown inside /results, /cart, /profile) */}
        {showCompactSearch && (
          <div id="nav-compact-search" className="flex items-center gap-2.5 ml-1 min-w-0">
            <div
              id="header-category-wrapper"
              data-dropdown-zone="header-category"
              className="relative shrink-0"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveDropdown(isHeaderCatOpen ? 'none' : 'header-category');
                }}
                aria-haspopup="true"
                aria-expanded={isHeaderCatOpen}
                className="btn-light-pill h-[40px] px-4 text-[13px] font-medium"
              >
                <span className="category-label">{activeShoppingCategory}</span>
                <svg
                  className="w-3.5 h-3.5 ink-secondary"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
                </svg>
              </button>

              {isHeaderCatOpen && (
                <div
                  id="header-category-menu"
                  onClick={(e) => e.stopPropagation()}
                  className="dropdown-popover-left absolute left-0 top-[48px] w-[225px] rounded-[22px] liquid-glass-strong p-1.5"
                >
                  {categories.map((cat) => {
                    const active = activeShoppingCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => selectShoppingCategory(cat, pathname === '/results')}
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
            </div>

            <form
              ref={headerFormRef}
              id="header-search-form"
              onSubmit={handleHeaderSearchSubmit}
              className="search-shell h-[40px] w-[210px] sm:w-[300px] xl:w-[340px] px-4 flex items-center justify-between"
            >
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                <svg
                  className="w-4 h-4 ink-secondary shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="6.5" />
                  <path strokeLinecap="round" d="M19.5 19.5l-3.8-3.8" />
                </svg>
                <input
                  ref={headerInputRef}
                  id="header-search-input"
                  type="text"
                  value={activeSearchQuery}
                  onChange={(e) => handleLiveSearchInput(e.target.value)}
                  className="daam-search-input w-full min-w-0 text-[13.5px] font-medium placeholder-[#868a96] truncate"
                  placeholder="Search products, brands..."
                />
              </div>
              {activeSearchQuery.trim().length > 0 && (
                <button
                  type="button"
                  id="header-clear-search"
                  onClick={clearSearchQuery}
                  className="text-[12px] font-medium ink-muted hover:opacity-75 px-1.5 cursor-pointer"
                  aria-label="Clear search"
                >
                  ✕
                </button>
              )}
            </form>
          </div>
        )}
      </div>

      {/* Right: Contextual Controls (Location, Cart, Theme, Profile) */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Delivery Location Pill Dropdown (Hidden on Profile view) */}
        {DAAM_FEATURES.headerLocationPicker && !isProfile && (
          <div
            className="relative"
            id="nav-location-dropdown-wrapper"
            data-dropdown-zone="location"
          >
            <button
              id="nav-location-trigger"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveDropdown(isLocationOpen ? 'none' : 'location');
              }}
              className="btn-light-pill h-[40px] px-4 text-[13px] flex items-center gap-2"
              title="Select delivery address"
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
                  d="M12 21s-7-5.5-7-11a7 7 0 1114 0c0 5.5-7 11-7 11z"
                />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              <span className="hidden md:inline ink-secondary font-normal">Deliver to</span>
              <span
                id="nav-location-text"
                className="ink-primary font-semibold max-w-[130px] sm:max-w-[175px] truncate"
              >
                {activeLocation?.label ?? 'Set location'}
              </span>
              <svg
                id="nav-location-chevron"
                className={`w-3.5 h-3.5 ink-secondary transition-transform duration-200 shrink-0 ${
                  isLocationOpen ? 'rotate-180' : ''
                }`}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
              </svg>
            </button>

            {isLocationOpen && (
              <div
                id="nav-location-dropdown"
                onClick={(e) => e.stopPropagation()}
                className="dropdown-popover absolute right-0 mt-2 w-[340px] rounded-[24px] liquid-glass-strong p-4 z-50 text-left"
              >
                <div className="flex items-center justify-between px-1.5 pb-2.5 border-b hairline-border">
                  <span className="text-[11px] font-semibold uppercase tracking-wider ink-secondary">
                    Delivery Location
                  </span>
                  <Link
                    href="/profile"
                    onClick={() => closeAllDropdowns()}
                    className="text-[12px] font-medium ink-primary hover:underline"
                  >
                    Manage in Profile →
                  </Link>
                </div>

                {/* Live Auto-Update Location Switch */}
                <div className="mt-3 p-3 rounded-[18px] subtle-glass flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold ink-primary flex items-center gap-1.5">
                      <span
                        id="auto-loc-indicator-dot"
                        style={{
                          backgroundColor: autoLocationEnabled ? '#16a34a' : '#868a96',
                        }}
                        className="w-2 h-2 rounded-full shrink-0"
                      />
                      <span>Auto-update location</span>
                    </div>
                    <div
                      id="dropdown-autoloc-status"
                      className="text-[11px] ink-secondary truncate mt-0.5"
                    >
                      {autoLocationStatus}
                    </div>
                  </div>
                  <button
                    id="dropdown-autoloc-switch"
                    type="button"
                    role="switch"
                    aria-checked={autoLocationEnabled}
                    aria-label="Toggle automatic location updates"
                    onClick={toggleAutoLocationPreference}
                    className="pill-switch"
                  >
                    <span className="pill-switch-thumb" />
                  </button>
                </div>

                <div className="text-[10.5px] font-semibold uppercase tracking-wider ink-muted px-1.5 pt-3 pb-1.5">
                  Saved Addresses
                </div>
                <div
                  id="nav-dropdown-addresses-list"
                  className="space-y-1.5 max-h-[210px] overflow-y-auto"
                >
                  {locations.length === 0 ? (
                    <div className="px-2 py-3 text-[12px] ink-muted">No saved addresses yet.</div>
                  ) : (
                    locations.map((loc, idx) => {
                      const isSelected = idx === locIndex;
                      return (
                        <div
                          key={`${loc.label}-${idx}`}
                          onClick={() => {
                            selectSavedLocation(idx);
                            closeAllDropdowns();
                          }}
                          className={`cursor-pointer p-3 rounded-[18px] transition flex items-start justify-between gap-2 ${
                            isSelected ? 'active-glass-box' : 'subtle-glass hover:opacity-90'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-[10px] font-semibold uppercase px-2.5 py-0.5 rounded-full ${
                                  isSelected ? 'btn-dark-pill' : 'liquid-glass ink-secondary'
                                }`}
                              >
                                {loc.tag}
                              </span>
                              <span className="text-[13px] font-semibold ink-primary truncate">
                                {loc.label}
                              </span>
                            </div>
                            <div className="text-[11.5px] ink-secondary font-normal truncate mt-0.5">
                              {loc.area}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                closeAllDropdowns();
                                openAddressModal('edit', idx, e.currentTarget);
                              }}
                              className="text-[11.5px] font-medium ink-primary hover:underline shrink-0 px-1.5 py-0.5 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeAddress(idx);
                              }}
                              className="btn-light-pill h-[24px] px-2.5 text-[11px] font-medium hover:text-rose-500 shrink-0"
                              aria-label={`Remove ${loc.label}`}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="pt-3 mt-3 border-t hairline-border">
                  <button
                    type="button"
                    onClick={(e) => {
                      closeAllDropdowns();
                      openAddressModal('add', null, e.currentTarget);
                    }}
                    className="btn-dark-pill w-full h-[38px] text-[12.5px]"
                  >
                    <span>+ Add Address Manually</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Cart Pill Button (Hidden inside Cart views) */}
        {DAAM_FEATURES.headerCartLink && !isCart && (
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
        {DAAM_FEATURES.headerThemeToggle && (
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
        )}

        {/* Profile Avatar Pill (Hidden when inside Profile view) */}
        {DAAM_FEATURES.headerProfileLink && !isProfile && (
          <Link
            id="header-profile-btn"
            href="/profile"
            onClick={() => closeAllDropdowns()}
            className="btn-light-pill relative w-10 h-10 !p-0 overflow-hidden"
            title="Your Profile"
            aria-label="Open your profile"
          >
            {profile.avatarDataUrl ? (
              <img
                src={profile.avatarDataUrl}
                alt="Profile photo"
                className="w-full h-full object-cover"
              />
            ) : (
              <span
                style={{ backgroundColor: profile.presetBg, color: '#ffffff' }}
                className="w-full h-full flex items-center justify-center text-[12px] font-semibold"
              >
                {profile.presetInitials}
              </span>
            )}
          </Link>
        )}
      </div>
    </header>
  );
}

