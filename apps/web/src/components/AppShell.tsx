'use client';

import React, { useEffect } from 'react';
import { DAAM_FEATURES } from '@/lib/features';
import { useDaam } from '@/context/DaamContext';
import { SvgArtworkDefs } from './SvgArtworkDefs';
import { OverlayHost } from './overlays/OverlayHost';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { isOnboardingOpen, closeAllDropdowns } = useDaam();
  const isLocked = DAAM_FEATURES.onboardingGate && isOnboardingOpen;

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
        className={`relative z-10 flex flex-1 flex-col ${isLocked ? 'app-locked' : ''}`}
      >
        {children}
      </div>

      <OverlayHost />
    </>
  );
}
