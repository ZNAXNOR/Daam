'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { detectDaamExtension } from '@/lib/extension';

export default function WelcomePage() {
  const [extensionInstalled, setExtensionInstalled] = useState(false);

  useEffect(() => {
    let active = true;
    void detectDaamExtension().then((result) => {
      if (active && result.installed) {
        setExtensionInstalled(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const installExtensionFromWelcome = () => {
    setExtensionInstalled(true);
  };

  return (
    <main
      id="view-welcome"
      className="view-section flex-1 flex flex-col items-center justify-center w-full max-w-[540px] mx-auto px-5 sm:px-6 py-12"
    >
      <div className="liquid-glass-strong w-full rounded-[28px] p-8 sm:p-9 text-center">
        {!extensionInstalled ? (
          <div id="welcome-install-state">
            <div className="w-12 h-12 rounded-full subtle-glass mx-auto mb-4 flex items-center justify-center ink-primary">
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v1a3 3 0 003 3h10a3 3 0 003-3v-1"
                />
              </svg>
            </div>
            <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.03em] ink-primary mb-2">
              Add the Daam Extension.
            </h1>
            <p className="text-[14.5px] ink-secondary leading-relaxed mb-7">
              Install Daam for Chrome so live store comparisons appear automatically whenever you
              browse products online.
            </p>

            <div className="w-full grid grid-cols-3 items-start mb-7 subtle-glass rounded-[22px] py-4 px-2">
              <div className="flex flex-col items-center px-2">
                <svg
                  className="w-5 h-5 ink-primary mb-2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.85}
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="M20 20l-4.35-4.35" />
                </svg>
                <span className="text-[12px] leading-snug ink-primary font-medium">
                  Instant
                  <br />
                  price match
                </span>
              </div>
              <div className="flex flex-col items-center px-2 border-x hairline-border">
                <svg
                  className="w-5 h-5 ink-primary mb-2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.85}
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 3L3 8l9 5 9-5-9-5z"
                  />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 12.5l9 5 9-5" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l9 5 9-5" />
                </svg>
                <span className="text-[12px] leading-snug ink-primary font-medium">
                  16+ Indian
                  <br />
                  retailers
                </span>
              </div>
              <div className="flex flex-col items-center px-2">
                <svg
                  className="w-5 h-5 ink-primary mb-2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.85}
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                  />
                </svg>
                <span className="text-[12px] leading-snug ink-primary font-medium">
                  Zero ad
                  <br />
                  tracking
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={installExtensionFromWelcome}
              className="btn-dark-pill w-full h-[46px] text-[14px]"
            >
              <span>Add to Chrome — Free</span>
              <span>→</span>
            </button>
          </div>
        ) : (
          <div id="welcome-installed-state" className="text-left">
            <div className="w-10 h-10 rounded-full btn-dark-pill mb-5 pointer-events-none">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>

            <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.03em] ink-primary mb-2">
              Thank you for installing Daam.
            </h1>
            <p className="text-[14.5px] ink-secondary leading-relaxed mb-6">
              Daam is ready in Chrome. Open any product page or head straight to the Homepage to
              compare offers across stores.
            </p>

            <div className="subtle-glass rounded-[20px] p-4 mb-7 flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-full liquid-glass flex items-center justify-center shrink-0 mt-0.5 ink-primary">
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.9}
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 17v5M9 10.76a2 2 0 01-1.11 1.79l-1.78.9A2 2 0 005 15.24V16h14v-.76a2 2 0 00-1.11-1.79l-1.78-.9A2 2 0 0115 10.76V6a1 1 0 011-1h.5a.5.5 0 000-1h-9a.5.5 0 000 1H8a1 1 0 011 1v4.76z"
                  />
                </svg>
              </div>
              <div className="text-[13px] leading-relaxed">
                <div className="font-semibold ink-primary mb-0.5">Pin Daam to your toolbar</div>
                <p className="ink-secondary">
                  Click the Extensions icon in Chrome&apos;s top-right bar and pin Daam for
                  one-click access while you shop.
                </p>
              </div>
            </div>

            <Link
              href="/search"
              className="btn-dark-pill w-full h-[46px] px-6 text-[14px] no-underline"
            >
              <span>Continue to Daam</span>
              <span>→</span>
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

