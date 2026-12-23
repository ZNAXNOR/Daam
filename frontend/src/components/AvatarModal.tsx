'use client';

import React from 'react';
import { useDaam } from '@/context/DaamContext';
import { OriginModal } from './OriginModal';

const PRESET_BADGES = [
  { initials: 'AM', bg: '#0c0d10', size: 'text-[15px]' },
  { initials: '⚡', bg: '#2563eb', size: 'text-[18px]' },
  { initials: '✦', bg: '#059669', size: 'text-[18px]' },
  { initials: '◆', bg: '#d97706', size: 'text-[18px]' },
] as const;

export function AvatarModal() {
  const {
    avatarModal,
    closeAvatarModal,
    setAvatarDataUrl,
    selectPresetAvatar,
    removeProfileAvatar,
  } = useDaam();

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 320 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setAvatarDataUrl(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  return (
    <OriginModal
      id="avatar-modal-overlay"
      isOpen={avatarModal.isOpen}
      triggerEl={avatarModal.triggerEl}
      onClose={closeAvatarModal}
      panelClassName="liquid-glass-strong origin-modal-panel w-full max-w-[380px] rounded-[28px] p-6 relative text-center"
    >
      <button
        type="button"
        onClick={closeAvatarModal}
        className="btn-light-pill absolute top-4 right-4 w-8 h-8 !p-0 text-[13px]"
        aria-label="Close avatar modal"
      >
        ✕
      </button>
      <h3 className="text-[18px] font-bold ink-primary mb-1">Profile Picture</h3>
      <p className="text-[12.5px] ink-secondary mb-5">
        Upload a photo or select a studio monogram.
      </p>

      <label className="btn-dark-pill w-full h-[44px] text-[13px] cursor-pointer mb-4">
        <span>Upload Photo from Device</span>
        <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
      </label>

      <div className="text-[11px] font-semibold uppercase tracking-wider ink-muted mb-2.5">
        Studio Badges
      </div>
      <div className="grid grid-cols-4 gap-2.5 mb-4">
        {PRESET_BADGES.map((badge) => (
          <button
            key={badge.initials}
            type="button"
            onClick={() => selectPresetAvatar(badge.initials, badge.bg)}
            style={{ backgroundColor: badge.bg }}
            className={`h-14 rounded-full text-white font-semibold ${badge.size} cursor-pointer`}
          >
            {badge.initials}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={removeProfileAvatar}
        className="text-[12px] font-medium ink-secondary hover:text-rose-500 underline cursor-pointer"
      >
        Reset to default initials
      </button>
    </OriginModal>
  );
}

