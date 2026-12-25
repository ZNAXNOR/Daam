import Link from 'next/link';

export default function AboutPage() {
  return (
    <main
      id="view-about"
      className="view-section flex-1 w-full max-w-[960px] mx-auto px-5 sm:px-8 pt-6 pb-16"
    >
      <div className="liquid-glass rounded-[28px] p-7 sm:p-10 space-y-8">
        <div className="border-b hairline-border pb-6">
          <span className="inline-flex subtle-glass rounded-full px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-3">
            About Daam
          </span>
          <h1 className="text-[30px] sm:text-[38px] font-bold tracking-[-0.03em] ink-primary leading-tight mb-3">
            One independent search layer for Indian commerce.
          </h1>
          <p className="text-[15px] ink-secondary leading-relaxed max-w-[740px]">
            Online shopping in India is fragmented across marketplaces, quick-commerce apps, online
            pharmacies, and diagnostic labs. Comparing a single item—or a full household
            basket—often means juggling a dozen tabs, inconsistent delivery charges, and sponsored
            placements that prioritize ad spend over price.{' '}
            <strong className="ink-primary font-semibold">Daam</strong> is an independent shopping
            search and price-comparison utility built to bring clarity, speed, and neutrality back
            to everyday buying decisions.
          </p>
        </div>

        {/* How Daam Works */}
        <div className="space-y-4">
          <h2 className="text-[18px] font-bold ink-primary">How Daam Works</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="subtle-glass rounded-[22px] p-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider ink-muted mb-2">
                01 · Unified Multi-Vertical Search
              </div>
              <h3 className="text-[15px] font-semibold ink-primary mb-1.5">Canonical Matching</h3>
              <p className="text-[13px] ink-secondary leading-relaxed">
                Query once across E-commerce, Quick Commerce, Pharmacy, and Diagnostic Lab Tests.
                Daam normalizes product titles, storage/pack variants, and specifications into
                canonical listings so you can compare like-for-like offers without manually
                re-filtering across platforms.
              </p>
            </div>
            <div className="subtle-glass rounded-[22px] p-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider ink-muted mb-2">
                02 · Universal Cart
              </div>
              <h3 className="text-[15px] font-semibold ink-primary mb-1.5">
                True Basket Comparison
              </h3>
              <p className="text-[13px] ink-secondary leading-relaxed">
                The lowest headline price rarely reflects the true checkout cost once shipping and
                handling fees apply. Build your list once in the Universal Cart and compare complete
                store-by-store basket totals—including estimated delivery charges and stock
                availability—side by side.
              </p>
            </div>
            <div className="subtle-glass rounded-[22px] p-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider ink-muted mb-2">
                03 · Local-First Personalization
              </div>
              <h3 className="text-[15px] font-semibold ink-primary mb-1.5">
                Your Stores, Your Device
              </h3>
              <p className="text-[13px] ink-secondary leading-relaxed">
                Enable or disable connected retailers at any time, manage delivery PIN codes, and
                inspect historical price movements—all stored locally in your browser rather than
                locked behind mandatory account walls or profiling servers.
              </p>
            </div>
            <div className="subtle-glass rounded-[22px] p-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider ink-muted mb-2">
                04 · Open Price Index
              </div>
              <h3 className="text-[15px] font-semibold ink-primary mb-1.5">
                Auditable Transparency
              </h3>
              <p className="text-[13px] ink-secondary leading-relaxed">
                Through the Data tab, Daam publishes structured, anonymized, aggregate pricing
                snapshots in JSON and CSV so researchers, developers, and consumers can
                independently verify category price movements over time.
              </p>
            </div>
          </div>
        </div>

        {/* Core Operating Principles */}
        <div className="space-y-3">
          <h2 className="text-[18px] font-bold ink-primary">Core Principles</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-[13px] leading-relaxed">
            <div className="subtle-glass rounded-[20px] p-4">
              <div className="font-semibold ink-primary mb-1">Zero Pay-to-Rank Bias</div>
              <p className="ink-secondary">
                Search results and store comparisons are ordered strictly by objective criteria
                (lowest price, availability, or your selected sort)—never by paid placement.
              </p>
            </div>
            <div className="subtle-glass rounded-[20px] p-4">
              <div className="font-semibold ink-primary mb-1">Privacy by Architecture</div>
              <p className="ink-secondary">
                Shopping research should never require surrendering your browsing history. Daam runs
                local-first with zero third-party ad trackers.
              </p>
            </div>
            <div className="subtle-glass rounded-[20px] p-4">
              <div className="font-semibold ink-primary mb-1">Direct-to-Retailer Checkout</div>
              <p className="ink-secondary">
                Daam never sits in the middle of your payments or orders. When you are ready to
                buy, you check out directly on the official retailer’s website or app.
              </p>
            </div>
          </div>
        </div>

        {/* Legal Role & True Nature Disclosure */}
        <div className="subtle-glass rounded-[22px] p-6 space-y-3.5">
          <h2 className="text-[16px] font-bold ink-primary">
            Role &amp; Platform Disclosure (True Nature of Service)
          </h2>
          <ul className="space-y-2.5 text-[13px] ink-secondary leading-relaxed list-disc pl-5">
            <li>
              <strong className="ink-primary font-semibold">
                Independent Discovery Utility, Not a Seller:
              </strong>{' '}
              Daam operates strictly as a price-discovery and search aggregation tool. Daam does not
              sell, stock, manufacture, ship, dispense, or fulfill any physical goods,
              pharmaceuticals, or diagnostic lab services listed on the platform.
            </li>
            <li>
              <strong className="ink-primary font-semibold">
                Third-Party Fulfillment &amp; Liability:
              </strong>{' '}
              All purchases, payments, deliveries, warranties, returns, cancellations, medical
              prescription checks (for pharmacy items), and clinical sample collections (for
              diagnostic tests) take place exclusively with the respective third-party retailer and
              are governed by their terms and policies.
            </li>
            <li>
              <strong className="ink-primary font-semibold">
                Dynamic Pricing &amp; Availability:
              </strong>{' '}
              Online prices, shipping fees, coupon eligibility, and inventory fluctuate rapidly and
              vary by PIN code. While Daam aims to present accurate, up-to-date comparisons, the
              final payable amount is always confirmed by the retailer at checkout.
            </li>
            <li>
              <strong className="ink-primary font-semibold">
                Trademarks &amp; Non-Affiliation:
              </strong>{' '}
              All retailer names, brand marks, product names, and logos remain the property of their
              respective owners and are used strictly for factual product identification and
              comparison. Unless explicitly stated otherwise, Daam is not affiliated with, endorsed
              by, or sponsored by any listed merchant.
            </li>
          </ul>
        </div>

        <div className="pt-4 border-t hairline-border flex flex-wrap items-center justify-between gap-4">
          <div className="text-[13px] ink-secondary">
            For contact:{' '}
            <a
              href="mailto:support.daam@gmail.com"
              className="font-medium ink-primary hover:underline"
            >
              support.daam@gmail.com
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/privacy"
              className="btn-light-pill h-[38px] px-4 text-[12.5px] no-underline"
            >
              Read Privacy Policy
            </Link>
            <Link href="/search" className="btn-dark-pill h-[38px] px-5 text-[12.5px] no-underline">
              Start Searching →
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

