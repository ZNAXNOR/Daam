'use client';

import { useDaam } from '@/context/DaamContext';
import { BackButton } from '@/components/BackButton';

export interface CartStepperHeaderBlockProps {
  stage: 'universal' | 'compare';
}

/**
 * Cart top navigation bar with back links, Step 1 → Step 2 indicator, and Clear Cart action.
 */
export function CartStepperHeaderBlock({ stage }: CartStepperHeaderBlockProps) {
  const { previousRoute, cartStats, clearEntireCart } = useDaam();
  const backLabel = previousRoute === '/results' ? 'Back to Search Results' : 'Back to Home';

  if (stage === 'compare') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <BackButton href="/cart" label="Back to Universal Cart" variant="dark" />
          <BackButton
            href={previousRoute}
            label={backLabel}
            labelClassName="back-btn-label"
          />
        </div>

        <div className="hidden md:flex items-center gap-2 subtle-glass rounded-full px-4 py-1.5 text-[12px] font-medium">
          <span className="w-5 h-5 rounded-full subtle-glass flex items-center justify-center text-[10.5px] ink-primary">
            ✓
          </span>
          <span className="ink-secondary">Universal Cart</span>
          <span className="ink-muted mx-1">→</span>
          <span className="w-5 h-5 rounded-full btn-dark-pill !text-[10.5px] pointer-events-none">
            2
          </span>
          <span className="ink-primary font-semibold">Store-wise Comparison</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
      <div className="flex items-center gap-3">
        <BackButton
          href={previousRoute}
          label={backLabel}
          labelClassName="back-btn-label"
        />

        <div className="hidden sm:flex items-center gap-2 subtle-glass rounded-full px-4 py-1.5 text-[12px] font-medium">
          <span className="w-5 h-5 rounded-full btn-dark-pill !text-[10.5px] pointer-events-none">
            1
          </span>
          <span className="ink-primary font-semibold">Universal Cart</span>
          <span className="ink-muted mx-1">→</span>
          <span className="w-5 h-5 rounded-full subtle-glass flex items-center justify-center text-[10.5px] ink-secondary">
            2
          </span>
          <span className="ink-secondary">Store-wise Comparison</span>
        </div>
      </div>

      {cartStats.totalUnits > 0 && (
        <button
          id="universal-clear-btn"
          type="button"
          onClick={clearEntireCart}
          className="text-[13px] ink-secondary hover:text-rose-500 underline font-medium transition cursor-pointer"
        >
          Clear cart
        </button>
      )}
    </div>
  );
}
