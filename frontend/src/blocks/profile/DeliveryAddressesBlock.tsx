'use client';

import { useDaam } from '@/context/DaamContext';
import { AddressCard } from '@/components/AddressCard';
import { PillSwitch } from '@/components/PillSwitch';

/**
 * Profile delivery addresses card with active location badge, auto-update switch,
 * add CTA, and `AddressCard` grid.
 */
export function DeliveryAddressesBlock() {
  const {
    locations,
    locIndex,
    activeLocation,
    selectSavedLocation,
    removeAddress,
    autoLocationEnabled,
    toggleAutoLocationPreference,
    openAddressModal,
  } = useDaam();

  return (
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
            Enable auto-update once to keep your delivery location synced automatically, or add
            manual addresses.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="subtle-glass rounded-full px-3.5 h-[38px] flex items-center gap-2.5">
            <span className="text-[12px] font-medium ink-primary">Auto-update</span>
            <PillSwitch
              id="profile-autoloc-switch"
              checked={autoLocationEnabled}
              onToggle={toggleAutoLocationPreference}
              ariaLabel="Toggle automatic location updates"
            />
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
          locations.map((loc, idx) => (
            <AddressCard
              key={`${loc.label}-${idx}`}
              location={loc}
              isSelected={idx === locIndex}
              variant="full"
              onSelect={() => selectSavedLocation(idx)}
              onEdit={(triggerEl) => openAddressModal('edit', idx, triggerEl)}
              onRemove={() => removeAddress(idx)}
            />
          ))
        )}
      </div>
    </div>
  );
}
