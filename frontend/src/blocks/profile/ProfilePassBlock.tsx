'use client';

import React, { useState } from 'react';
import { retailersConfig } from '@/lib/api';
import {
  DAAM_ACCENT_PALETTE,
  USER_CLASSIFICATIONS,
  type UserClassification,
} from '@/lib/config';
import { sanitizeHandleInput } from '@/lib/ui';
import { useDaam } from '@/context/DaamContext';
import { useUsernameAvailability } from '@/hooks/useUsernameAvailability';
import { GoogleAccountCard } from '@/components/GoogleAccountCard';
import { ProfileAvatar } from '@/components/ProfileAvatar';

const SWATCH_COLORS = ['#0c0d10', '#2563eb', '#059669', '#d97706'] as const;

/**
 * Profile Pass card containing accent banner, avatar picker, identity & inline edit form,
 * optional Google account card, theme-synced vector QR card, and summary stats.
 */
export function ProfilePassBlock() {
  const {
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
    cartStats,
    wishlist,
    enabledStoresCount,
    openAvatarModal,
    openQrScanModal,
  } = useDaam();

  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [draftHandle, setDraftHandle] = useState(profile.handle);
  const [draftBio, setDraftBio] = useState(profile.bio);
  const [draftClassification, setDraftClassification] = useState<UserClassification>(
    profile.classification,
  );

  const activeAccent = DAAM_ACCENT_PALETTE[profile.accentIndex] || DAAM_ACCENT_PALETTE[0];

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
            className="relative rounded-full shadow-md border-[3px] border-white overflow-hidden cursor-pointer block"
            title="Change profile photo"
          >
            <ProfileAvatar
              avatarDataUrl={profile.avatarDataUrl}
              initials={profile.presetInitials}
              bgColor={profile.presetBg}
              alt="Profile avatar"
              size="lg"
              imgId="profile-avatar-img"
              initialsId="profile-avatar-initials"
            />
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
        <GoogleAccountCard
          variant="profile"
          email={profile.googleEmail}
          emailUpdatesOptIn={profile.emailUpdatesOptIn}
          isSigningIn={isGoogleSigningIn}
          onConnect={async () => {
            await connectGoogleAccount();
          }}
          onDisconnect={disconnectGoogleAccount}
          onToggleEmailUpdates={toggleEmailUpdatesOptIn}
        />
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
  );
}
