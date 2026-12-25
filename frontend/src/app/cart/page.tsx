'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CartStepperHeaderBlock } from '@/blocks/cart/CartStepperHeaderBlock';
import { UniversalCartBlock } from '@/blocks/cart/UniversalCartBlock';
import { StoreComparisonGridBlock } from '@/blocks/cart/StoreComparisonGridBlock';

function CartContent() {
  const searchParams = useSearchParams();
  const stage = searchParams.get('stage') === 'compare' ? 'compare' : 'universal';

  if (stage === 'compare') {
    return (
      <main
        id="view-cart"
        className="view-section flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-2 sm:pt-3 pb-16"
      >
        <CartStepperHeaderBlock stage="compare" />
        <StoreComparisonGridBlock />
      </main>
    );
  }

  return (
    <main
      id="view-universal-cart"
      className="view-section flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-2 sm:pt-3 pb-16"
    >
      <CartStepperHeaderBlock stage="universal" />
      <UniversalCartBlock />
    </main>
  );
}

export default function CartPage() {
  return (
    <Suspense
      fallback={
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-8 pb-16">
          <div className="liquid-glass rounded-[28px] p-10 text-center ink-secondary text-[14px]">
            Loading cart…
          </div>
        </main>
      }
    >
      <CartContent />
    </Suspense>
  );
}
