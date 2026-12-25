import Link from 'next/link';

export default function PrivacyPage() {
  return (
    <main
      id="view-privacy"
      className="view-section flex-1 w-full max-w-[920px] mx-auto px-5 sm:px-8 pt-6 pb-16"
    >
      <div className="liquid-glass rounded-[28px] p-7 sm:p-10 space-y-7">
        <div className="border-b hairline-border pb-5">
          <span className="inline-flex subtle-glass rounded-full px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-3">
            Privacy Policy
          </span>
          <h1 className="text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] ink-primary leading-tight">
            Privacy Policy &amp; Data Protection Disclosure
          </h1>
          <p className="text-[13px] ink-muted mt-2">
            Effective December 2026 · Applies to the Daam Web Application &amp; Browser Extension ·
            Aligned with India’s Digital Personal Data Protection Act, 2023 (DPDP Act) &amp; Chrome
            Web Store User Data Policy
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-[16px] font-bold ink-primary">1. Plain-English Overview</h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed">
            Daam is built to compare retail prices across Indian online stores without tracking your
            personal life. Our architecture is{' '}
            <strong className="ink-primary font-semibold">local-first</strong>: your Universal Cart,
            wishlisted products, enabled retailers, optional profile pass, theme setting, and saved
            delivery PIN codes stay in your browser storage—not on a profiling server. This policy
            explains truthfully what Daam processes, what we strictly never collect, how optional
            location lookups interact with public APIs, and how you control your data.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-[16px] font-bold ink-primary">2. Information Daam Processes</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-[13px] leading-relaxed">
            <div className="subtle-glass rounded-[20px] p-4">
              <div className="font-semibold ink-primary mb-1">A. Local Browser Storage</div>
              <p className="ink-secondary">
                Stored strictly on your device (
                <code className="font-mono text-[11.5px]">localStorage</code> /{' '}
                <code className="font-mono text-[11.5px]">chrome.storage.local</code>): cart items
                and quantities, wishlist, connected store toggles, saved addresses/PINs,
                auto-location preference, theme, and optional Daam Pass profile fields. Clearing
                site data or uninstalling removes it immediately.
              </p>
            </div>
            <div className="subtle-glass rounded-[20px] p-4">
              <div className="font-semibold ink-primary mb-1">B. On-Page Product Context</div>
              <p className="ink-secondary">
                When searching on Daam or browsing a supported retailer product page with the
                extension active, Daam reads only the minimal commerce context needed to match
                offers: product title, variant/specs, SKU identifier, listed price, retailer domain,
                and your selected 6-digit PIN code.
              </p>
            </div>
            <div className="subtle-glass rounded-[20px] p-4">
              <div className="font-semibold ink-primary mb-1">C. Optional Location Auto-Fetch</div>
              <p className="ink-secondary">
                If you grant browser location permission or enter a 6-digit PIN code, your browser
                queries public postal or reverse-geocoding endpoints (such as India Post PIN lookup,
                OpenStreetMap Nominatim, BigDataCloud, or IP geolocation fallback) solely to resolve
                your city, area, and PIN code. Daam does not store location history on remote
                servers.
              </p>
            </div>
            <div className="subtle-glass rounded-[20px] p-4">
              <div className="font-semibold ink-primary mb-1">D. Voluntary Feedback</div>
              <p className="ink-secondary">
                If you submit optional post-uninstall feedback, we process only the reason and
                optional note you provide to improve store coverage and accuracy. Please do not
                enter sensitive personal, financial, or medical details in feedback text.
              </p>
            </div>
            <div className="subtle-glass rounded-[20px] p-4 md:col-span-2">
              <div className="font-semibold ink-primary mb-1">
                E. Optional Google Sign-In &amp; Email Updates
              </div>
              <p className="ink-secondary">
                Signing in with Google is strictly optional. If you choose to connect Google, Daam
                stores only your Google display name and email address to support profile sync.
                Product and price update emails are strictly opt-in (disabled by default) and
                include one-click unsubscribe as well as an instant opt-out toggle in your Profile.
                Daam never accesses your Gmail inbox, contacts, or Google Drive.
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-bold ink-primary">
            3. Information Daam Strictly Never Collects
          </h2>
          <ul className="text-[13.5px] ink-secondary leading-relaxed list-disc pl-5 space-y-1.5">
            <li>General web browsing history, search engine history, or activity on non-shopping tabs.</li>
            <li>Account passwords, authentication cookies, OTPs, or login credentials.</li>
            <li>Payment cards, UPI IDs, bank details, billing inputs, or private checkout receipts.</li>
            <li>Private emails, messages, medical prescriptions, or personal diagnostic lab reports.</li>
            <li>Third-party ad tracking identifiers, cross-site behavioral profiles, or data broker feeds.</li>
          </ul>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-[16px] font-bold ink-primary">
            4. Chrome Extension Permissions &amp; Limited Use Compliance
          </h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed">
            The Daam browser extension requests host access strictly on supported Indian e-commerce,
            quick-commerce, pharmacy, and diagnostics domains to display inline price comparisons,
            plus <code className="font-mono text-[12px]">storage</code> permission to persist your
            local settings. Use of data received from browser APIs strictly complies with the{' '}
            <strong className="ink-primary font-semibold">
              Chrome Web Store User Data Policy
            </strong>
            , including Limited Use requirements:
          </p>
          <div className="subtle-glass rounded-[20px] p-4 text-[13px] ink-secondary space-y-1.5">
            <div>
              • Data is used solely to deliver and improve Daam’s user-facing price comparison
              features.
            </div>
            <div>• We never sell user data to third parties, advertisers, or data brokers.</div>
            <div>
              • We never transfer data for personalized advertising, retargeting, or
              creditworthiness evaluation.
            </div>
            <div>
              • Human inspection is prohibited except with your explicit consent (e.g., support
              requests), for security/abuse prevention, or as required by applicable law.
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-bold ink-primary">
            5. Third-Party Links, Public APIs &amp; Open Data
          </h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed">
            Clicking <em>Visit</em> or <em>Checkout</em> redirects you directly to external retailer
            sites governed by their own privacy policies and terms. Public utility endpoints called
            directly from your browser (web fonts, PIN verification, reverse geocoding) receive
            standard HTTP metadata (such as IP address) solely to fulfill your request. Datasets
            published under Daam’s <strong>Data</strong> tab contain exclusively public catalog
            and aggregate pricing metadata with zero personal data. Daam does not accept paid
            placement to alter price rankings.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-bold ink-primary">
            6. Retention, Security &amp; Your Rights (India DPDP Act, 2023)
          </h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed">
            Local data stays on your device until you clear browser storage or uninstall Daam. Under
            applicable laws—including India’s{' '}
            <strong className="ink-primary font-semibold">
              Digital Personal Data Protection Act, 2023
            </strong>
            —you have the right to access a summary of any personal data held by us (such as support
            emails), correct your details, erase your data immediately (locally via browser settings
            or remotely by request), withdraw location, email, or extension consent at any time
            without penalty (including signing out of optional Google Sign-In), and escalate
            privacy concerns to our Grievance Officer. Daam is a
            general-audience utility and is not directed at minors under 18 years of age.
          </p>
        </section>

        <section className="subtle-glass rounded-[20px] p-5 space-y-1.5 text-[13px] ink-secondary">
          <h2 className="text-[14.5px] font-bold ink-primary mb-1">
            7. Contact &amp; Grievance Redressal
          </h2>
          <div>
            <strong className="ink-primary font-semibold">For contact:</strong>{' '}
            <a
              href="mailto:support.daam@gmail.com"
              className="font-medium ink-primary hover:underline"
            >
              support.daam@gmail.com
            </a>
          </div>
          <div>
            <strong className="ink-primary font-semibold">Response Standard:</strong> Inquiries are
            acknowledged within 48 hours and formal grievances addressed within 15–30 days as
            prescribed under applicable Indian law.
          </div>
        </section>

        <div className="pt-4 border-t hairline-border flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/about"
            className="btn-light-pill h-[38px] px-4 text-[12.5px] no-underline"
          >
            About Daam
          </Link>
          <Link href="/search" className="btn-dark-pill h-[38px] px-5 text-[12.5px] no-underline">
            Back to Homepage
          </Link>
        </div>
      </div>
    </main>
  );
}

