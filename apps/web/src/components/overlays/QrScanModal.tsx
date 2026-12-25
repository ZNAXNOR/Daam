'use client';

import { useDaam } from '@/context/DaamContext';
import { OriginModal } from './OriginModal';

export function QrScanModal() {
  const {
    qrScanModal,
    closeQrScanModal,
    profile,
    enabledStoresCount,
    wishlist,
    cartStats,
    profileQrSvg,
    downloadProfileQr,
    copyProfileQrText,
  } = useDaam();

  return (
    <OriginModal
      id="qr-scan-modal-overlay"
      isOpen={qrScanModal.isOpen}
      triggerEl={qrScanModal.triggerEl}
      onClose={closeQrScanModal}
      zClass="z-[70]"
      panelClassName="liquid-glass-strong origin-modal-panel relative w-full max-w-[400px] rounded-[28px] p-7 text-center"
    >
      <button
        type="button"
        onClick={closeQrScanModal}
        className="btn-light-pill absolute top-4 right-4 w-9 h-9 !p-0"
        aria-label="Close QR modal"
      >
        ✕
      </button>
      <div className="text-[11px] font-semibold uppercase tracking-widest ink-muted mb-3">
        Daam Profile Pass
      </div>
      <div
        style={{ backgroundColor: profile.presetBg }}
        className="w-16 h-16 rounded-full mx-auto mb-2.5 text-white font-semibold text-[20px] flex items-center justify-center overflow-hidden shadow-md"
      >
        {profile.avatarDataUrl ? (
          <img
            id="scan-modal-avatar-img"
            src={profile.avatarDataUrl}
            alt="Profile photo"
            className="w-full h-full object-cover"
          />
        ) : (
          <span id="scan-modal-avatar-initials">{profile.presetInitials || 'AM'}</span>
        )}
      </div>
      <h3 id="scan-modal-name" className="text-[20px] font-bold ink-primary">
        {profile.name}
      </h3>
      <p id="scan-modal-handle" className="text-[13px] font-medium ink-secondary">
        {profile.handle}
      </p>
      <p className="text-[11.5px] ink-muted mt-1">Joined since {profile.joinedSince}</p>
      {profile.bio && (
        <p id="scan-modal-bio" className="text-[12.5px] ink-secondary mt-1.5">
          {profile.bio}
        </p>
      )}

      <div className="grid grid-cols-3 gap-2 mt-4 mb-5">
        <div className="subtle-glass rounded-[16px] py-2">
          <div id="scan-modal-stores" className="font-bold text-[15px]">
            {enabledStoresCount}
          </div>
          <div className="text-[10.5px] ink-secondary">Stores</div>
        </div>
        <div className="subtle-glass rounded-[16px] py-2">
          <div id="scan-modal-saved" className="font-bold text-[15px]">
            {wishlist.size}
          </div>
          <div className="text-[10.5px] ink-secondary">Saved</div>
        </div>
        <div className="subtle-glass rounded-[16px] py-2">
          <div id="scan-modal-cart" className="font-bold text-[15px]">
            {cartStats.totalUnits}
          </div>
          <div className="text-[10.5px] ink-secondary">In Cart</div>
        </div>
      </div>

      <div className="w-[196px] h-[196px] rounded-[24px] liquid-glass p-3 mx-auto flex items-center justify-center">
        <div
          id="scan-modal-qr-code"
          className="w-full h-full flex items-center justify-center"
          dangerouslySetInnerHTML={{ __html: profileQrSvg }}
        />
      </div>

      <div className="flex gap-2.5 mt-5">
        <button
          type="button"
          onClick={downloadProfileQr}
          className="btn-dark-pill flex-1 h-[42px] text-[12.5px]"
        >
          Download PNG
        </button>
        <button
          type="button"
          onClick={() => void copyProfileQrText()}
          className="btn-light-pill flex-1 h-[42px] text-[12.5px]"
        >
          Copy Link
        </button>
      </div>
    </OriginModal>
  );
}

