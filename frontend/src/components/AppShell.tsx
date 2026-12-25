'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { isStandaloneShareRoute } from '@/lib/extension';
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
  const pathname = usePathname();
  const { isOnboardingOpen, closeAllDropdowns } = useDaam();

  // Standalone share routes (/product/[id], /u/[handle]) stay clean & mobile-adaptive without desktop chrome.
  const isStandalone = isStandaloneShareRoute(pathname);

  // Global outside-pointerdown handler closing all dropdown popovers before click/focus shifts occur.
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-dropdown-zone]')) return;
      closeAllDropdowns();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [closeAllDropdowns]);

  if (isStandalone) {
    return (
      <>
        <SvgArtworkDefs />
        <div className="relative z-10 min-h-screen flex flex-col">{children}</div>
        <Toast />
      </>
    );
  }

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
