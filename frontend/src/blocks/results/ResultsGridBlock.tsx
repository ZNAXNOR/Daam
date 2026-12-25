'use client';

import { useCallback, useState } from 'react';
import { retailersConfig, searchProducts } from '@/lib/api';
import { useDaam } from '@/context/DaamContext';
import { ResultsGridSkeleton, RetryErrorBanner } from '@/components/AsyncStates';
import { ProductCard } from '@/components/ProductCard';

export interface ResultsGridBlockProps {
  queryParam?: string;
}

/**
 * Results grid handling loading skeletons, retryable errors, empty state with
 * direct retailer fallback links, and responsive `ProductCard` rendering.
 */
export function ResultsGridBlock({ queryParam = '' }: ResultsGridBlockProps) {
  const {
    activeShoppingCategory,
    activeSearchQuery,
    filteredProducts,
    cart,
    updateCartQuantity,
    wishlist,
    toggleWishlist,
    openProductModal,
    openExternalStoreSearch,
    resetAllFilters,
  } = useDaam();

  const [isLoadingResults, setIsLoadingResults] = useState(false);
  const [resultsError, setResultsError] = useState<string | null>(null);

  const rawQuery = activeSearchQuery.trim();

  const retrySearch = useCallback(async () => {
    setIsLoadingResults(true);
    setResultsError(null);
    try {
      await searchProducts({ query: queryParam, category: activeShoppingCategory });
    } catch {
      setResultsError('Unable to load search results. Please try again.');
    } finally {
      setIsLoadingResults(false);
    }
  }, [activeShoppingCategory, queryParam]);

  return (
    <>
      {resultsError && (
        <RetryErrorBanner message={resultsError} onRetry={() => void retrySearch()} />
      )}

      {isLoadingResults ? (
        <ResultsGridSkeleton count={8} />
      ) : (
        <div
          id="products-grid"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
        >
          {filteredProducts.length === 0 ? (
            <div className="col-span-full liquid-glass rounded-[24px] p-10 text-center">
              <h3 className="text-[17px] font-bold ink-primary">No matching products found</h3>
              <p className="text-[13px] ink-secondary mt-1 mb-5 max-w-[480px] mx-auto">
                Try adjusting your filters or search directly on a connected retailer below.
              </p>
              {rawQuery && (
                <div className="flex flex-wrap justify-center gap-2 mb-5">
                  {retailersConfig.slice(0, 6).map((store) => (
                    <button
                      key={store.key}
                      type="button"
                      onClick={() => openExternalStoreSearch(store.key, rawQuery)}
                      className="btn-light-pill h-[38px] px-4 text-[12px] font-medium"
                    >
                      Search {store.key} ↗
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={resetAllFilters}
                className="btn-dark-pill h-[38px] px-5 text-[12.5px]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                minPrice={p._minPrice}
                maxPrice={p._maxPrice}
                offerCount={p._offers.length}
                liked={wishlist.has(p.id)}
                quantity={cart[p.id] || 0}
                onOpen={(triggerEl) => openProductModal(p.id, triggerEl)}
                onToggleWishlist={() => toggleWishlist(p.id)}
                onIncrementCart={() => updateCartQuantity(p.id, 1)}
                onDecrementCart={() => updateCartQuantity(p.id, -1)}
              />
            ))
          )}
        </div>
      )}
    </>
  );
}
