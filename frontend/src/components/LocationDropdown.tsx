'use client';

import Link from 'next/link';
import type { SavedLocation } from '@/lib/config';
import { AddressCard } from './AddressCard';
import { PillSwitch } from './PillSwitch';

export interface LocationDropdownProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  locations: readonly SavedLocation[];
  activeIndex: number;
  activeLocation?: SavedLocation;
  onSelectLocation: (idx: number) => void;
  onEditLocation: (idx: number, triggerEl: HTMLElement) => void;
  onRemoveLocation: (idx: number) => void;
  onAddLocation: (triggerEl: HTMLElement) => void;
  autoLocationEnabled: boolean;
  autoLocationStatus: string;
  onToggleAutoLocation: () => void;
  manageHref?: string;
}

/**
 * Header delivery-location trigger pill and popover composing `PillSwitch` and `AddressCard`.
 */
export function LocationDropdown({
  isOpen,
  onToggle,
  onClose,
  locations,
  activeIndex,
  activeLocation,
  onSelectLocation,
  onEditLocation,
  onRemoveLocation,
  onAddLocation,
  autoLocationEnabled,
  autoLocationStatus,
  onToggleAutoLocation,
  manageHref = '/profile',
}: LocationDropdownProps) {
  return (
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
          onToggle();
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
          aria-hidden="true"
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
          className="ink-primary font-semibold max-w-[130px] sm:max-w-[155px] truncate"
        >
          {activeLocation?.label ?? 'Set location'}
        </span>
        <svg
          id="nav-location-chevron"
          className={`w-3.5 h-3.5 ink-secondary transition-transform duration-200 shrink-0 ${
            isOpen ? 'rotate-180' : ''
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {isOpen && (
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
              href={manageHref}
              onClick={onClose}
              className="text-[12px] font-medium ink-primary hover:underline"
            >
              Manage in Profile →
            </Link>
          </div>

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
            <PillSwitch
              id="dropdown-autoloc-switch"
              checked={autoLocationEnabled}
              onToggle={onToggleAutoLocation}
              ariaLabel="Toggle automatic location updates"
            />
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
              locations.map((loc, idx) => (
                <AddressCard
                  key={`${loc.label}-${idx}`}
                  location={loc}
                  isSelected={idx === activeIndex}
                  variant="compact"
                  onSelect={() => {
                    onSelectLocation(idx);
                    onClose();
                  }}
                  onEdit={(triggerEl) => {
                    onClose();
                    onEditLocation(idx, triggerEl);
                  }}
                  onRemove={() => onRemoveLocation(idx)}
                />
              ))
            )}
          </div>

          <div className="pt-3 mt-3 border-t hairline-border">
            <button
              type="button"
              onClick={(e) => {
                onClose();
                onAddLocation(e.currentTarget);
              }}
              className="btn-dark-pill w-full h-[38px] text-[12.5px]"
            >
              <span>+ Add Address Manually</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
