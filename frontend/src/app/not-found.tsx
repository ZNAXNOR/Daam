import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center w-full max-w-[520px] mx-auto px-5 py-16 text-center">
      <div className="liquid-glass-strong w-full rounded-[28px] p-9 sm:p-11 flex flex-col items-center">
        <div className="daam-logo text-[56px] leading-none mb-3">404</div>
        <h1 className="text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] ink-primary mb-2">
          Page not found.
        </h1>
        <p className="text-[14px] ink-secondary leading-relaxed mb-7 max-w-[340px]">
          This link may have moved, expired, or never existed. Head back to Daam to compare prices
          across stores.
        </p>
        <Link href="/" className="btn-dark-pill h-[44px] px-6 text-[13.5px] no-underline">
          <span>Back to Homepage</span>
          <span>→</span>
        </Link>
      </div>
    </main>
  );
}

