'use client';

import React, { useEffect, useState } from 'react';
import type { SavedLocation } from '@/lib/config';
import { useDaam } from '@/context/DaamContext';
import { OriginModal } from './OriginModal';

const ADDRESS_TAGS: readonly Exclude<SavedLocation['tag'], 'Live'>[] = [
  'Home',
  'Office',
  'Studio',
  'Other',
];

export function AddressModal() {
  const {
    addressModal,
    closeAddressModal,
    locations,
    saveAddress,
    addressModalStatus,
    setAddressModalStatus,
    enableAndFetchLocationNow,
    showToast,
  } = useDaam();

  const [editIdx, setEditIdx] = useState<number>(-1);
  const [tag, setTag] = useState<Exclude<SavedLocation['tag'], 'Live'>>('Home');
  const [pincode, setPincode] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [area, setArea] = useState<string>('');

  useEffect(() => {
    if (!addressModal.isOpen) return;
    const { mode, editIdx: targetIdx } = addressModal.data;
    if (mode === 'edit' && targetIdx !== null && locations[targetIdx]) {
      const item = locations[targetIdx];
      setEditIdx(targetIdx);
      setCity(item.city);
      setPincode(item.pincode);
      setArea(item.area);
      setTag(item.tag === 'Live' ? 'Home' : item.tag);
    } else {
      setEditIdx(-1);
      setCity('');
      setPincode('');
      setArea('');
      setTag('Home');
    }
  }, [addressModal.data, addressModal.isOpen, locations]);

  const lookupPincodeDetails = async (rawPin: string) => {
    const cleanPin = rawPin.replace(/\D/g, '').slice(0, 6);
    setPincode(cleanPin);
    if (cleanPin.length !== 6) return;
    try {
      setAddressModalStatus(`Looking up PIN ${cleanPin}…`);
      const res = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`);
      const data = (await res.json()) as Array<{
        Status?: string;
        PostOffice?: Array<{ Name?: string; District?: string; Block?: string; State?: string }>;
      }>;
      if (Array.isArray(data) && data[0]?.Status === 'Success' && data[0]?.PostOffice?.length) {
        const po = data[0].PostOffice[0];
        const nextCity = po.District || po.Block || po.State || '';
        if (nextCity) setCity(nextCity);
        setArea((prev) =>
          prev.trim() ? prev : [po.Name, po.District, po.State].filter(Boolean).join(', '),
        );
        setAddressModalStatus(`Verified PIN ${cleanPin}: ${po.Name ?? ''}, ${po.District ?? ''}`);
      }
    } catch {
      setAddressModalStatus('Enter city and locality below.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCity = city.trim();
    const cleanPin = pincode.trim();
    const cleanArea = area.trim();
    if (!cleanCity || !cleanArea || !/^[1-9][0-9]{5}$/.test(cleanPin)) {
      showToast('Enter a valid city, area, and 6-digit PIN');
      return;
    }
    saveAddress({ city: cleanCity, pincode: cleanPin, tag, area: cleanArea }, editIdx);
  };

  const handleAutoFetch = () => {
    enableAndFetchLocationNow(({ city: c, pincode: p, area: a }) => {
      if (c) setCity(c);
      if (p) setPincode(p);
      if (a) setArea(a);
    });
  };

  const isEdit = addressModal.data.mode === 'edit' && addressModal.data.editIdx !== null;

  return (
    <OriginModal
      id="address-modal-overlay"
      isOpen={addressModal.isOpen}
      triggerEl={addressModal.triggerEl}
      onClose={closeAddressModal}
      panelClassName="liquid-glass-strong origin-modal-panel w-full max-w-[460px] rounded-[28px] p-7 relative"
    >
      <button
        type="button"
        onClick={closeAddressModal}
        className="btn-light-pill absolute top-5 right-5 w-8 h-8 !p-0 text-[13px]"
        aria-label="Close address modal"
      >
        ✕
      </button>

      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-full subtle-glass ink-primary flex items-center justify-center shrink-0">
          <svg
            className="w-5 h-5"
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
        </div>
        <div>
          <h3 id="address-modal-title" className="text-[18px] font-bold ink-primary leading-tight">
            {isEdit ? 'Edit Delivery Address' : 'Add Delivery Address'}
          </h3>
          <p className="text-[12.5px] ink-secondary font-normal">
            Enable auto-update once or enter your 6-digit PIN code.
          </p>
        </div>
      </div>

      <div className="p-3.5 rounded-[20px] subtle-glass flex items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="text-[12.5px] font-semibold ink-primary">
            Auto-fetch &amp; keep updated
          </div>
          <div id="address-autofetch-status" className="text-[11.5px] ink-secondary truncate">
            {addressModalStatus}
          </div>
        </div>
        <button
          type="button"
          onClick={handleAutoFetch}
          className="btn-dark-pill h-[34px] px-4 text-[12px] shrink-0"
        >
          <span>Auto-fetch</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-[11.5px] font-medium ink-secondary mb-1.5">
            Address Label
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            {ADDRESS_TAGS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTag(t)}
                data-tag={t}
                className={`addr-tag-btn h-[32px] px-4 text-[12px] ${
                  tag === t ? 'btn-dark-pill' : 'btn-light-pill'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="address-input-pincode"
              className="block text-[11.5px] font-medium ink-secondary mb-1"
            >
              Pincode
            </label>
            <input
              id="address-input-pincode"
              type="text"
              required
              maxLength={6}
              minLength={6}
              pattern="[1-9][0-9]{5}"
              inputMode="numeric"
              value={pincode}
              onChange={(e) => void lookupPincodeDetails(e.target.value)}
              placeholder="e.g. 400710"
              className="w-full h-[40px] px-4 rounded-full subtle-glass text-[13px] font-medium ink-primary focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="address-input-city"
              className="block text-[11.5px] font-medium ink-secondary mb-1"
            >
              City
            </label>
            <input
              id="address-input-city"
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Navi Mumbai"
              className="w-full h-[40px] px-4 rounded-full subtle-glass text-[13px] font-medium ink-primary focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="address-input-area"
            className="block text-[11.5px] font-medium ink-secondary mb-1"
          >
            Flat, Street &amp; Locality
          </label>
          <input
            id="address-input-area"
            type="text"
            required
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="e.g. MIDC Industrial Area, Rabale"
            className="w-full h-[40px] px-4 rounded-full subtle-glass text-[13px] font-medium ink-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={closeAddressModal}
            className="btn-light-pill h-[40px] px-4 text-[12.5px]"
          >
            Cancel
          </button>
          <button type="submit" className="btn-dark-pill h-[40px] px-5 text-[13px]">
            <span>Save &amp; Set Active</span>
          </button>
        </div>
      </form>
    </OriginModal>
  );
}

