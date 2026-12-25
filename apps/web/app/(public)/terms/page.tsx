import Link from 'next/link';

export default function TermsPage() {
  return (
    <main
      id="view-terms"
      className="view-section flex-1 w-full max-w-[920px] mx-auto px-5 sm:px-8 pt-6 pb-16"
    >
      <div className="liquid-glass rounded-[28px] p-7 sm:p-10 space-y-7">
        <div className="border-b hairline-border pb-5">
          <span className="inline-flex subtle-glass rounded-full px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-3">
            Terms of Use
          </span>
          <h1 className="text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] ink-primary leading-tight">
            Terms of Use
          </h1>
          <p className="text-[13px] ink-muted mt-2">
            Effective December 2026 · Applies to the Daam Web Application &amp; Browser Extension
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-[16px] font-bold ink-primary">
            1. Discovery-Only Platform (Non-Seller Role)
          </h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed">
            Daam is an independent shopping search and price-comparison utility. Daam does not sell,
            stock, manufacture, ship, dispense, or fulfill any products, medicines, or diagnostic
            lab tests displayed on the platform. Every order, payment, delivery, cancellation,
            warranty claim, and return occurs exclusively between you and the third-party retailer
            under that retailer’s own terms and policies.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-bold ink-primary">
            2. Dynamic Pricing &amp; Availability Disclaimer
          </h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed">
            Retail prices, shipping fees, coupon discounts, delivery ETAs, and stock availability
            change frequently and vary by delivery PIN code. Daam displays the latest available
            snapshot with a freshness timestamp where possible, but makes no guarantee that a
            listed price or stock status will match checkout. Always confirm the final payable
            amount, prescription requirements, and delivery window directly on the retailer’s site
            or app before placing an order.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-bold ink-primary">
            3. Transparent Affiliate Link Disclosure
          </h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed">
            Some outbound retailer links on Daam may become affiliate links in the future to help
            support hosting and open-data maintenance at zero extra cost to you. If a qualifying
            purchase is made through an affiliate link, Daam may earn a small commission. Affiliate
            relationships never influence price rankings, product matching, or comparison order—offers
            are always ranked strictly by objective criteria such as availability and price.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-bold ink-primary">
            4. Trademarks &amp; Acceptable Use
          </h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed">
            Retailer names, brand marks, and product titles belong to their respective owners and
            are shown solely for factual identification and price comparison. You agree not to
            misuse Daam, disrupt service availability, or attempt automated abuse against Daam
            endpoints or connected public utilities.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-bold ink-primary">
            5. Changes &amp; Limitation of Liability
          </h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed">
            Daam is provided on an “as is” and “as available” basis without warranties of any kind.
            To the fullest extent permitted by applicable law, Daam is not liable for pricing
            discrepancies, merchant fulfillment issues, or indirect losses arising from use of the
            service. We may update these terms as features evolve; continued use after updates
            constitutes acceptance of the revised terms.
          </p>
        </section>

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
              Privacy Policy
            </Link>
            <Link href="/search" className="btn-dark-pill h-[38px] px-5 text-[12.5px] no-underline">
              Back to Homepage
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

