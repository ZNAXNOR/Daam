'use client';

import React, { useEffect } from 'react';
import { useDaam } from '@/context/DaamContext';
import { SvgArtworkDefs } from './SvgArtworkDefs';
import { Header } from './Header';
import { Footer } from './Footer';
import { OnboardingOverlay } from './OnboardingOverlay';
import { ProductModal } from './ProductModal';
import { AddressModal } from './AddressModal';
import { AvatarModal } from './AvatarModal';
import { QrScanModal } from './QrScanModal';
import { Toast } from './Toast';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { isOnboardingOpen, closeAllDropdowns } = useDaam();

  // Global outside-click handler closing all dropdown popovers.
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-dropdown-zone]')) return;
      closeAllDropdowns();
    };
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [closeAllDropdowns]);

  return (
    <>
      <SvgArtworkDefs />
      <div
        id="app-shell"
        className={`relative z-10 min-h-screen flex flex-col ${isOnboardingOpen ? 'app-locked' : ''}`}
      >
        <Header />
        {children}
        <Footer />
      </div>

      <OnboardingOverlay />
      <AddressModal />
      <AvatarModal />
      <ProductModal />
      <QrScanModal />
      <Toast />
    </>
  );
}

