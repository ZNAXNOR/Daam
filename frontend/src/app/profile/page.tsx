'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { productsData, retailersConfig } from '@/lib/api';
import {
  DAAM_ACCENT_PALETTE,
  USER_CLASSIFICATIONS,
  type UserClassification,
} from '@/lib/config';
import { useDaam } from '@/context/DaamContext';
import { ProductArtwork } from '@/components/ProductArtwork';
import { GoogleMark } from '@/components/GoogleMark';
import { useUsernameAvailability } from '@/hooks/useUsernameAvailability';

function sanitizeHandleInput(raw: string): string {
  const cleaned = raw
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]/g, '');
  return cleaned ? `@${cleaned}` : '';
}

const SWATCH_COLORS = ['#0c0d10', '#2563eb', '#059669', '#d97706'] as const;

export default function ProfilePage() {
  const {
    previousRoute,
    profile,
    isGoogleSigningIn,
    connectGoogleAccount,
    disconnectGoogleAccount,
    toggleEmailUpdatesOptIn,
    updateProfile,
    setProfileAccent,
    profileQrSvg,
    downloadProfileQr,
    copyProfileQrText,
    catalogProducts,
    cartStats,
    wishlist,
    toggleWishlist,
    connectedSources,
    enabledStoresCount,
    toggleShoppingSource,
    locations,
    locIndex,
    activeLocation,
    selectSavedLocation,
    removeAddress,
    autoLocationEnabled,
    toggleAutoLocationPreference,
    openAddressModal,
    openAvatarModal,
    openQrScanModal,
    openProductModal,
  } = useDaam();

  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [draftHandle, setDraftHandle] = useState(profile.handle);
  const [draftBio, setDraftBio] = useState(profile.bio);
  const [draftClassification, setDraftClassification] = useState<UserClassification>(
    profile.classification,
  );

  const backLabel = previousRoute === '/results' ? 'Back to Search Results' : 'Back to Home';
  const activeAccent = DAAM_ACCENT_PALETTE[profile.accentIndex] || DAAM_ACCENT_PALETTE[0];

  const savedProducts = useMemo(() => {
    const source = catalogProducts.length ? catalogProducts : productsData;
    return source.filter((p) => wishlist.has(p.id));
  }, [catalogProducts, wishlist]);

  const toggleEdit = () => {
    if (!isEditing) {
      setDraftName(profile.name);
      setDraftHandle(profile.handle);
      setDraftBio(profile.bio);
      setDraftClassification(profile.classification);
    }
    setIsEditing((prev) => !prev);
  };

  const handleCheck = useUsernameAvailability(draftHandle, {
    currentHandle: profile.handle,
    enabled: isEditing,
  });

  const canSaveProfile =
    draftName.trim().length > 0 &&
    draftHandle.replace(/^@+/, '').trim().length >= 2 &&
    handleCheck.status !== 'checking' &&
    handleCheck.status !== 'taken' &&
    handleCheck.status !== 'invalid';

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveProfile) return;
    updateProfile({
      name: draftName,
      handle: draftHandle,
      bio: draftBio,
      classification: draftClassification,
    });
    setIsEditing(false);
  };

  return (
    <main
      id="view-profile"
      className="view-section flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-2 pb-16"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <Link
          href={previousRoute}
          className="btn-light-pill h-[38px] px-4 text-[13px] font-medium flex items-center gap-2 no-underline"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m6-6l-6 6 6 6" />
          </svg>
          <span className="back-btn-label">{backLabel}</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 4 Columns: Profile Pass + Adaptive QR + Connected Stores */}
        <div className="lg:col-span-4 space-y-6">
          <div className="liquid-glass rounded-[28px] p-6 relative overflow-hidden">
            <div
              id="profile-pass-banner"
              className="h-20 -mx-6 -mt-6 mb-4 px-6 pt-4 flex items-start justify-between"
              style={{ background: activeAccent.gradient }}
            >
              <span className="inline-flex items-center gap-1.5 bg-white/15 text-white text-[10.5px] font-semibold tracking-wider px-3 py-1 rounded-full border border-white/20">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80]" />
                DAAM PASS
              </span>
              <button
                type="button"
                onClick={toggleEdit}
                className="bg-white text-[#0c0d10] rounded-full px-3.5 py-1 text-[11.5px] font-semibold transition hover:opacity-90 cursor-pointer"
              >
                Edit Profile
              </button>
            </div>

            {/* Avatar Picker Trigger */}
            <div className="flex items-end justify-start -mt-11 mb-3 px-1">
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => openAvatarModal(e.currentTarget)}
                  style={{ backgroundColor: profile.presetBg }}
                  className="relative w-16 h-16 rounded-full text-white font-semibold text-[20px] flex items-center justify-center shadow-md border-[3px] border-white overflow-hidden cursor-pointer"
                  title="Change profile photo"
                >
                  {profile.avatarDataUrl ? (
                    <img
                      id="profile-avatar-img"
                      src={profile.avatarDataUrl}
                      alt="Profile avatar"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span id="profile-avatar-initials">{profile.presetInitials}</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => openAvatarModal(e.currentTarget)}
                  className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#0c0d10] text-white text-[13px] flex items-center justify-center font-semibold border-2 border-white cursor-pointer"
                  title="Update profile picture"
                >
                  +
                </button>
              </div>
            </div>

            {/* Identity */}
            <div className="px-1">
              <h2 id="profile-user-name" className="text-[20px] font-bold ink-primary leading-tight">
                {profile.name}
              </h2>
              <p id="profile-user-handle" className="text-[13px] font-medium ink-secondary mt-0.5">
                {profile.handle}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <span className="subtle-glass rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ink-secondary">
                  {profile.classification}
                </span>
                <span className="text-[11px] ink-muted">Joined since {profile.joinedSince}</span>
              </div>
              {profile.bio && (
                <p
                  id="profile-user-bio"
                  className="text-[13px] ink-secondary font-normal mt-2 leading-relaxed"
                >
                  {profile.bio}
                </p>
              )}
            </div>

            {/* Inline Edit Form */}
            {isEditing && (
              <form
                id="profile-edit-form"
                onSubmit={handleSaveProfile}
                className="pt-4 mt-4 border-t hairline-border space-y-3"
              >
                <div>
                  <label className="block text-[11.5px] font-medium ink-secondary mb-1">
                    Display Name
                  </label>
                  <input
                    id="input-profile-name"
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full h-[38px] px-4 rounded-full subtle-glass text-[13px] font-medium ink-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium ink-secondary mb-1">
                    Username
                  </label>
                  <input
                    id="input-profile-handle"
                    type="text"
                    value={draftHandle}
                    onChange={(e) => setDraftHandle(sanitizeHandleInput(e.target.value))}
                    className="w-full h-[38px] px-4 rounded-full subtle-glass text-[13px] font-medium ink-primary focus:outline-none"
                  />
                  {handleCheck.status !== 'idle' && (
                    <p
                      className={`text-[11px] font-medium mt-1 px-2 ${
                        handleCheck.status === 'taken' || handleCheck.status === 'invalid'
                          ? 'text-rose-500'
                          : handleCheck.status === 'available'
                            ? 'text-[#16a34a]'
                            : 'ink-muted'
                      }`}
                    >
                      {handleCheck.message}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium ink-secondary mb-1">Bio</label>
                  <input
                    id="input-profile-bio"
                    type="text"
                    value={draftBio}
                    onChange={(e) => setDraftBio(e.target.value)}
                    className="w-full h-[38px] px-4 rounded-full subtle-glass text-[13px] font-medium ink-primary focus:outline-none"
                  />
                </div>
                <div>
                  <span className="block text-[11.5px] font-medium ink-secondary mb-1.5">
                    Classification
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {USER_CLASSIFICATIONS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setDraftClassification(option)}
                        className={`h-[30px] px-3 text-[11px] ${
                          draftClassification === option ? 'btn-dark-pill' : 'btn-light-pill'
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="btn-light-pill h-[34px] px-4 text-[12px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!canSaveProfile}
                    aria-disabled={!canSaveProfile}
                    className={`btn-dark-pill h-[34px] px-4 text-[12px] ${
                      !canSaveProfile ? 'opacity-50 !cursor-not-allowed' : ''
                    }`}
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {/* Optional Google Sign-In & Opt-In Email Updates */}
            <div className="mt-4">
              {profile.googleEmail ? (
                <div className="p-3.5 rounded-[20px] subtle-glass space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <GoogleMark className="w-3.5 h-3.5 ink-primary shrink-0" />
                      <span className="text-[12px] font-semibold ink-primary truncate">
                        {profile.googleEmail}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void disconnectGoogleAccount()}
                      className="btn-light-pill h-[26px] px-2.5 text-[11px] font-medium shrink-0 hover:text-rose-500"
                    >
                      Sign out
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-2.5 border-t hairline-border">
                    <span className="text-[11.5px] ink-secondary leading-snug">
                      Email me product &amp; price updates
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={profile.emailUpdatesOptIn}
                      aria-label="Email me product and price updates"
                      onClick={toggleEmailUpdatesOptIn}
                      className="pill-switch"
                    >
                      <span className="pill-switch-thumb" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isGoogleSigningIn}
                  onClick={() => void connectGoogleAccount()}
                  className="btn-light-pill w-full h-[38px] text-[12.5px] font-semibold"
                >
                  <GoogleMark className="w-3.5 h-3.5 ink-primary shrink-0" />
                  <span>{isGoogleSigningIn ? 'Connecting...' : 'Continue with Google'}</span>
                </button>
              )}
            </div>

            {/* Aesthetic Theme- & Accent-Adaptive Vector QR Card */}
            <div className="mt-4 p-4 rounded-[22px] subtle-glass">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={(e) => openQrScanModal(e.currentTarget)}
                  className="w-[96px] h-[96px] rounded-[20px] liquid-glass p-2 shrink-0 flex items-center justify-center cursor-pointer transition hover:scale-[1.03]"
                  title="Expand Daam Pass QR"
                >
                  <div
                    id="profile-qr-code"
                    className="w-full h-full flex items-center justify-center"
                    dangerouslySetInnerHTML={{ __html: profileQrSvg }}
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider ink-muted">
                    Profile Pass
                  </div>
                  <div className="text-[13.5px] font-semibold ink-primary leading-snug mt-0.5 truncate">
                    <span id="profile-qr-handle-label">{profile.handle}</span>
                  </div>
                  <p className="text-[11.5px] ink-secondary font-normal mt-0.5">
                    Theme-synced vector QR
                  </p>
                  <div className="flex items-center gap-2 mt-2.5">
                    {SWATCH_COLORS.map((hex, i) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setProfileAccent(i)}
                        style={{
                          backgroundColor: hex,
                          outline:
                            profile.accentIndex === i ? '2px solid var(--ink-primary)' : 'none',
                          outlineOffset: '3px',
                        }}
                        className="w-5 h-5 rounded-full accent-swatch cursor-pointer"
                        title={DAAM_ACCENT_PALETTE[i]?.label}
                        aria-label={`Set ${DAAM_ACCENT_PALETTE[i]?.label} accent`}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={(e) => openQrScanModal(e.currentTarget)}
                      className="btn-light-pill h-[28px] px-3 text-[11px] font-medium ml-auto"
                    >
                      Expand ↗
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex gap-2 mt-3">
                <button
                  type="button"
                  onClick={downloadProfileQr}
                  className="btn-light-pill flex-1 h-[32px] text-[11.5px] font-medium"
                >
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={() => void copyProfileQrText()}
                  className="btn-light-pill flex-1 h-[32px] text-[11.5px] font-medium"
                >
                  Copy Link
                </button>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-2 pt-4 mt-4 border-t hairline-border text-center">
              <div className="subtle-glass rounded-[16px] py-2.5 px-2">
                <div id="profile-stat-cart" className="text-[17px] font-bold ink-primary">
                  {cartStats.totalUnits}
                </div>
                <div className="text-[11px] font-medium ink-secondary">In Cart</div>
              </div>
              <div className="subtle-glass rounded-[16px] py-2.5 px-2">
                <div id="profile-stat-saved" className="text-[17px] font-bold ink-primary">
                  {wishlist.size}
                </div>
                <div className="text-[11px] font-medium ink-secondary">Wishlisted</div>
              </div>
              <div className="subtle-glass rounded-[16px] py-2.5 px-2">
                <div id="profile-stat-sources" className="text-[17px] font-bold ink-primary">
                  {enabledStoresCount}/{retailersConfig.length}
                </div>
                <div className="text-[11px] font-medium ink-secondary">Stores</div>
              </div>
            </div>
          </div>

          {/* Connected Stores with Sliding Pill Toggle Switches */}
          <div className="liquid-glass rounded-[28px] p-6">
            <div className="flex items-center justify-between pb-4 mb-4 border-b hairline-border">
              <div>
                <h3 className="text-[16px] font-semibold ink-primary">Connected Stores</h3>
                <p className="text-[12.5px] ink-secondary font-normal mt-0.5">
                  Toggle retailers included in comparisons.
                </p>
              </div>
            </div>
            <div id="profile-sources-list" className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {retailersConfig.map((store) => {
                const isOn = Boolean(connectedSources[store.key]);
                return (
                  <div
                    key={store.key}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-full subtle-glass"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isOn ? 'bg-[#16a34a]' : 'bg-[#868a96]'
                        } shrink-0`}
                      />
                      <span className="text-[13px] font-medium ink-primary truncate">
                        {store.key}
                      </span>
                      <span className="text-[11px] ink-muted hidden sm:inline">{store.group}</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isOn}
                      aria-label={`Toggle ${store.key}`}
                      onClick={() => toggleShoppingSource(store.key)}
                      className="pill-switch"
                    >
                      <span className="pill-switch-thumb" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 8 Columns: Delivery Addresses & Wishlisted Products */}
        <div className="lg:col-span-8 space-y-6">
          <div className="liquid-glass rounded-[28px] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b hairline-border">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-[18px] font-bold ink-primary">Delivery Addresses</h3>
                  <span
                    id="profile-active-location-pill"
                    className="subtle-glass ink-primary px-3 py-0.5 rounded-full text-[11.5px] font-medium"
                  >
                    {activeLocation ? `Active: ${activeLocation.label}` : 'No active location'}
                  </span>
                </div>
                <p className="text-[13px] ink-secondary font-normal mt-0.5">
                  Enable auto-update once to keep your delivery location synced automatically, or
                  add manual addresses.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="subtle-glass rounded-full px-3.5 h-[38px] flex items-center gap-2.5">
                  <span className="text-[12px] font-medium ink-primary">Auto-update</span>
                  <button
                    id="profile-autoloc-switch"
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
                <button
                  type="button"
                  onClick={(e) => openAddressModal('add', null, e.currentTarget)}
                  className="btn-dark-pill h-[38px] px-4 text-[12.5px]"
                >
                  <span>+ Add Address</span>
                </button>
              </div>
            </div>

            <div id="profile-locations-grid" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {locations.length === 0 ? (
                <div className="col-span-full rounded-[22px] subtle-glass p-6 text-center">
                  <p className="text-[13px] ink-secondary mb-3">No delivery address saved yet.</p>
                  <button
                    type="button"
                    onClick={(e) => openAddressModal('add', null, e.currentTarget)}
                    className="btn-dark-pill h-[36px] px-4 text-[12px]"
                  >
                    Add your first address
                  </button>
                </div>
              ) : (
                locations.map((loc, idx) => {
                  const isSelected = idx === locIndex;
                  return (
                    <div
                      key={`${loc.label}-${idx}`}
                      onClick={() => selectSavedLocation(idx)}
                      className={`cursor-pointer rounded-[22px] p-4 transition flex flex-col justify-between ${
                        isSelected ? 'active-glass-box' : 'subtle-glass hover:opacity-90'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10.5px] font-semibold uppercase tracking-wider px-3 py-0.5 rounded-full ${
                                isSelected ? 'btn-dark-pill' : 'liquid-glass ink-secondary'
                              }`}
                            >
                              {loc.tag}
                            </span>
                            {isSelected && (
                              <span className="text-[11.5px] font-semibold ink-primary">
                                ✓ Active
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openAddressModal('edit', idx, e.currentTarget);
                              }}
                              className="btn-light-pill px-3 py-1 text-[11px] font-medium"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeAddress(idx);
                              }}
                              className="btn-light-pill px-3 py-1 text-[11px] font-medium hover:text-rose-500"
                              aria-label={`Remove ${loc.label}`}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        <div className="text-[14.5px] font-semibold ink-primary">{loc.label}</div>
                        <div className="text-[12.5px] ink-secondary font-normal mt-0.5">
                          {loc.area}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="liquid-glass rounded-[28px] p-6">
            <div className="flex items-center justify-between pb-4 mb-4 border-b hairline-border">
              <div>
                <h3 className="text-[17px] font-bold ink-primary">Wishlisted Products</h3>
                <p className="text-[13px] ink-secondary font-normal mt-0.5">
                  Saved products for quick comparison and cart access.
                </p>
              </div>
              <span
                id="profile-saved-count-pill"
                className="btn-light-pill px-3.5 py-1.5 text-[12px] font-medium pointer-events-none"
              >
                {wishlist.size} saved
              </span>
            </div>

            <div id="profile-saved-grid">
              {savedProducts.length === 0 ? (
                <div className="py-8 text-center ink-secondary text-[13.5px]">
                  No wishlisted products yet. Tap the heart icon on any product card to save it
                  here.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {savedProducts.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-[20px] subtle-glass flex items-center justify-between gap-3"
                    >
                      <div
                        onClick={(e) => openProductModal(p.id, e.currentTarget)}
                        className="flex items-center gap-3 min-w-0 cursor-pointer"
                      >
                        <div className="w-14 h-14 rounded-[14px] liquid-glass flex items-center justify-center shrink-0 overflow-hidden p-1">
                          <ProductArtwork product={p} className="w-11 h-11" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold ink-primary truncate">
                            {p.name}
                          </div>
                          <div className="text-[12px] ink-secondary truncate">{p.variant}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleWishlist(p.id)}
                        className="btn-light-pill w-8 h-8 !p-0"
                        aria-label="Remove saved product"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

