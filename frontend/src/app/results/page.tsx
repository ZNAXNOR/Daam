'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDaam } from '@/context/DaamContext';
import { ResultsFilterSidebarBlock } from '@/blocks/results/ResultsFilterSidebarBlock';
import { ResultsToolbarBlock } from '@/blocks/results/ResultsToolbarBlock';
import { ResultsGridBlock } from '@/blocks/results/ResultsGridBlock';

function ResultsContent() {
  const searchParams = useSearchParams();
  const { activeSearchQuery, applyScopeFromParams } = useDaam();

  const queryParam = searchParams.get('q') ?? '';
  const categoryParam = searchParams.get('category');

  useEffect(() => {
    if (queryParam || categoryParam) {
      applyScopeFromParams(queryParam, categoryParam);
    } else if (!activeSearchQuery) {
      applyScopeFromParams('', null);
    }
    // Sync URL query params into scope when route query changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryParam, categoryParam]);

  return (
    <main
      id="view-results"
      className="view-section flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-3 pb-14"
    >
      <div className="flex flex-col lg:flex-row items-start gap-7">
        <ResultsFilterSidebarBlock />

        <section className="flex-1 min-w-0 w-full">
          <ResultsToolbarBlock />
          <ResultsGridBlock queryParam={queryParam} />
        </section>
      </div>
    </main>
  );
}

export default function ResultsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-8 pb-14">
          <div className="liquid-glass rounded-[24px] p-10 text-center ink-secondary text-[14px]">
            Loading results…
          </div>
        </main>
      }
    >
      <ResultsContent />
    </Suspense>
  );
}
