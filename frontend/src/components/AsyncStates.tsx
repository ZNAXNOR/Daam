'use client';

interface ShimmerBlockProps {
  className?: string;
}

export function ShimmerBlock({ className = '' }: ShimmerBlockProps) {
  return <div aria-hidden="true" className={`daam-shimmer rounded-full ${className}`} />;
}

export function ResultsGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading search results"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="liquid-glass rounded-[24px] p-4 flex flex-col justify-between min-w-0"
        >
          <div>
            <ShimmerBlock className="h-[176px] w-full !rounded-[18px]" />
            <div className="mt-3.5 px-1 space-y-2">
              <ShimmerBlock className="h-4 w-3/4" />
              <ShimmerBlock className="h-3 w-1/2" />
              <ShimmerBlock className="h-5 w-2/5 mt-2" />
            </div>
          </div>
          <ShimmerBlock className="h-[38px] w-full mt-3.5" />
        </div>
      ))}
    </div>
  );
}

export function ProductOffersSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading store offers" className="space-y-2">
      {Array.from({ length: count }).map((_, idx) => (
        <ShimmerBlock key={idx} className="h-[62px] w-full !rounded-[20px]" />
      ))}
    </div>
  );
}

export function CartComparisonSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading store basket comparison"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="liquid-glass rounded-[24px] p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-3 border-b hairline-border">
              <ShimmerBlock className="h-4 w-24" />
              <ShimmerBlock className="h-5 w-16" />
            </div>
            <ShimmerBlock className="h-9 w-full !rounded-[14px]" />
            <ShimmerBlock className="h-9 w-5/6 !rounded-[14px]" />
          </div>
          <div className="space-y-3">
            <ShimmerBlock className="h-14 w-full !rounded-[18px]" />
            <ShimmerBlock className="h-[42px] w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface RetryErrorBannerProps {
  message: string;
  onRetry: () => void;
  retryLabel?: string;
}

export function RetryErrorBanner({
  message,
  onRetry,
  retryLabel = 'Retry',
}: RetryErrorBannerProps) {
  return (
    <div
      role="alert"
      className="subtle-glass rounded-[20px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 mb-4"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-2 h-2 rounded-full bg-[#868a96] shrink-0" />
        <span className="text-[12.5px] font-medium ink-secondary">{message}</span>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="btn-light-pill h-[32px] px-3.5 text-[12px] font-semibold shrink-0"
      >
        {retryLabel}
      </button>
    </div>
  );
}

