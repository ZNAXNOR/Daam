'use client';

import { HomeWaveBackdrop } from '@/components/HomeWaveBackdrop';
import { HeroSearchBlock } from '@/blocks/home/HeroSearchBlock';

export default function HomePage() {
  return (
    <>
      <HomeWaveBackdrop />
      <main
        id="view-home"
        className="view-section flex-1 flex flex-col items-center justify-center relative z-10 min-h-[calc(100svh-140px)] px-5 sm:px-6 pb-12 pt-4"
      >
        <HeroSearchBlock />
      </main>
    </>
  );
}
