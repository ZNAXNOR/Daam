'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { productsData } from '@/lib/api';
import { useDaam } from '@/context/DaamContext';
import { ProductArtwork } from '@/components/ProductArtwork';
import { QuantityStepper } from '@/components/QuantityStepper';

/**
 * Step 1 Universal Cart card with editable item rows and comparison summary card.
 */
export function UniversalCartBlock() {
  const router = useRouter();
  const { cartStats, updateCartQuantity, setCartQuantity, openProductModal, showToast } =
    useDaam();

  const openCompareStage = () => {
    if (cartStats.totalUnits === 0) {
      showToast('Add at least 1 product to compare across stores');
      return;
    }
    router.push('/cart?stage=compare');
  };

  return (
    <div className="liquid-glass rounded-[28px] p-6 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b hairline-border">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-full btn-dark-pill flex items-center justify-center shrink-0 pointer-events-none">
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 4h2l2.4 11.2a2 2 0 002 1.6h7.8a2 2 0 001.9-1.4L21 7H6"
              />
              <circle cx="9.5" cy="19.5" r="1.5" />
              <circle cx="17" cy="19.5" r="1.5" />
            </svg>
          </div>
          <div>
            <h1 className="text-[22px] font-bold ink-primary tracking-[-0.025em] leading-tight">
              Your Universal Cart
            </h1>
            <p className="text-[13.5px] ink-secondary font-normal mt-0.5">
              Adjust product quantities below, then compare complete basket totals across stores.
            </p>
          </div>
        </div>

        <span
          id="universal-cart-count-pill"
          className="btn-light-pill px-4 py-2 text-[13px] font-semibold pointer-events-none"
        >
          {cartStats.totalUnits} {cartStats.totalUnits === 1 ? 'item' : 'items'} in cart
        </span>
      </div>

      <div id="universal-cart-body" className="mt-6">
        {cartStats.totalUnits === 0 ? (
          <div className="py-14 px-6 text-center flex flex-col items-center">
            <h2 className="text-[20px] font-bold ink-primary mb-1.5">
              Your Universal Cart is empty
            </h2>
            <p className="text-[14px] ink-secondary max-w-[420px] mb-6">
              Add products from search results to manage quantities and compare full basket totals
              across stores.
            </p>
            <Link href="/" className="btn-dark-pill h-[44px] px-6 text-[13.5px] no-underline">
              <span>Start Searching →</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            <div className="lg:col-span-8 space-y-3.5">
              {cartStats.entries.map(([id, qty]) => {
                const prod = productsData.find((p) => p.id === id);
                if (!prod) return null;
                const storeCount = Object.keys(prod.storePriceMap).length;
                return (
                  <div
                    key={prod.id}
                    className="liquid-glass rounded-[22px] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                  >
                    <div
                      onClick={(e) => openProductModal(prod.id, e.currentTarget)}
                      className="flex items-center gap-4 cursor-pointer flex-1 min-w-0"
                    >
                      <div className="w-20 h-20 rounded-[18px] subtle-glass flex items-center justify-center shrink-0 overflow-hidden p-1.5">
                        <ProductArtwork product={prod} className="w-16 h-16" />
                      </div>
                      <div className="min-w-0">
                        <span className="inline-flex subtle-glass rounded-full px-3 py-0.5 text-[11px] font-medium ink-secondary mb-1">
                          Available across {storeCount} stores
                        </span>
                        <h3 className="text-[16px] font-semibold ink-primary truncate">
                          {prod.name}
                        </h3>
                        <p className="text-[13px] ink-secondary font-normal truncate">
                          {prod.variant}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <QuantityStepper
                        quantity={qty}
                        size="md"
                        onDecrement={() => updateCartQuantity(prod.id, -1)}
                        onIncrement={() => updateCartQuantity(prod.id, 1)}
                      />
                      <button
                        type="button"
                        onClick={() => setCartQuantity(prod.id, 0)}
                        className="btn-light-pill w-9 h-9 !p-0"
                        title="Remove item"
                        aria-label="Remove item"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-4">
              <div className="rounded-[24px] subtle-glass p-6">
                <span className="inline-flex liquid-glass rounded-full px-3 py-1 text-[11px] font-semibold ink-primary mb-3">
                  STEP 1 OF 2 · UNIVERSAL CART
                </span>
                <h3 className="text-[18px] font-bold ink-primary">Ready to compare stores?</h3>
                <p className="text-[13px] ink-secondary font-normal mt-1">
                  Confirm quantities here, then view side-by-side store basket totals.
                </p>
                <div className="mt-5 pt-4 border-t hairline-border space-y-2 text-[13.5px]">
                  <div className="flex justify-between">
                    <span className="ink-secondary">Distinct products</span>
                    <span className="font-semibold ink-primary">{cartStats.uniqueCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="ink-secondary">Total units</span>
                    <span className="font-bold text-[16px] ink-primary">
                      {cartStats.totalUnits}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openCompareStage}
                  className="btn-dark-pill w-full h-[46px] text-[13.5px] mt-6"
                >
                  <span>Compare Store-wise Cart →</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
