'use client';

import type { SavedLocation } from '@/lib/config';

export interface AddressCardProps {
  location: SavedLocation;
  isSelected: boolean;
  variant: 'compact' | 'full';
  onSelect: () => void;
  onEdit: (triggerEl: HTMLElement) => void;
  onRemove: () => void;
}

/**
 * Reusable saved delivery address card (`compact` for LocationDropdown, `full` for Profile).
 */
export function AddressCard({
  location,
  isSelected,
  variant,
  onSelect,
  onEdit,
  onRemove,
}: AddressCardProps) {
  if (variant === 'compact') {
    return (
      <div
        onClick={onSelect}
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
              {location.tag}
            </span>
            <span className="text-[13px] font-semibold ink-primary truncate">
              {location.label}
            </span>
          </div>
          <div className="text-[11.5px] ink-secondary font-normal truncate mt-0.5">
            {location.area}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(e.currentTarget);
            }}
            className="text-[11.5px] font-medium ink-primary hover:underline shrink-0 px-1.5 py-0.5 cursor-pointer"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            className="btn-light-pill h-[24px] px-2.5 text-[11px] font-medium hover:text-rose-500 shrink-0"
            aria-label={`Remove ${location.label}`}
          >
            Remove
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={onSelect}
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
              {location.tag}
            </span>
            {isSelected && (
              <span className="text-[11.5px] font-semibold ink-primary">✓ Active</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(e.currentTarget);
              }}
              className="btn-light-pill px-3 py-1 text-[11px] font-medium"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
              className="btn-light-pill px-3 py-1 text-[11px] font-medium hover:text-rose-500"
              aria-label={`Remove ${location.label}`}
            >
              Remove
            </button>
          </div>
        </div>
        <div className="text-[14.5px] font-semibold ink-primary">{location.label}</div>
        <div className="text-[12.5px] ink-secondary font-normal mt-0.5">{location.area}</div>
      </div>
    </div>
  );
}
