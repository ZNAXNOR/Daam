'use client';

import React, { useEffect, useState } from 'react';
import { USER_CLASSIFICATIONS, type UserClassification } from '@/lib/config';
import { useDaam } from '@/context/DaamContext';
import { GoogleMark } from '../GoogleMark';
import { useUsernameAvailability } from '@/hooks/useUsernameAvailability';

function sanitizeHandleInput(raw: string): string {
  const cleaned = raw
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]/g, '');
  return cleaned ? `@${cleaned}` : '';
}

export function OnboardingOverlay() {
  const {
    profile,
    isGoogleSigningIn,
    connectGoogleAccount,
    disconnectGoogleAccount,
    toggleEmailUpdatesOptIn,
    isOnboardingOpen,
    onboardingMode,
    onboardingStage,
    handleOnboardingContinue,
    installExtensionInOnboarding,
    completeProfileOnboarding,
    completeOnboarding,
  } = useDaam();

  const [mounted, setMounted] = useState(false);
  const [animOpen, setAnimOpen] = useState(false);

  // Stage 3 identity & classification fields (1st Timer only).
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [classification, setClassification] = useState<UserClassification>(
    'All-Round Deal Hunter',
  );
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (isOnboardingOpen) {
      setMounted(true);
      setFormError('');
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setAnimOpen(true));
      });
    } else if (mounted) {
      setAnimOpen(false);
      timer = setTimeout(() => setMounted(false), 260);
    }

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (timer) clearTimeout(timer);
    };
  }, [isOnboardingOpen, mounted]);

  const handleCheck = useUsernameAvailability(handle, {
    enabled: mounted && isOnboardingOpen && onboardingStage === 3,
  });

  if (!mounted) return null;

  const isRepeater = onboardingMode === 'repeater';

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanSlug = handle.replace(/^@+/, '').trim();
    if (!cleanName) {
      setFormError('Please enter your display name.');
      return;
    }
    if (!cleanSlug) {
      setFormError('Please choose a @username handle.');
      return;
    }
    if (handleCheck.status === 'checking') {
      setFormError('Checking username availability...');
      return;
    }
    if (handleCheck.status === 'taken' || handleCheck.status === 'invalid') {
      setFormError('Please choose an available @username handle.');
      return;
    }
    setFormError('');
    completeProfileOnboarding({
      name: cleanName,
      handle: `@${cleanSlug}`,
      bio,
      classification,
    });
  };

  const handleOnboardingGoogle = async () => {
    const user = await connectGoogleAccount();
    if (user && !name.trim()) {
      setName(user.name);
      setFormError('');
    }
  };

  const canContinueOnboarding =
    name.trim().length > 0 &&
    handle.replace(/^@+/, '').trim().length >= 2 &&
    handleCheck.status === 'available';

  return (
    <div
      id="onboarding-overlay"
      className={`fixed inset-0 z-[60] flex items-center justify-center px-4 modal-backdrop ${
        animOpen ? 'is-open' : ''
      }`}
    >
      <div className="liquid-glass-strong origin-modal-panel relative w-full max-w-[448px] rounded-[30px] px-8 sm:px-10 py-9 text-center flex flex-col items-center max-h-[92vh] overflow-y-auto">
        {/* STAGE 1: Welcome (Repeater = ONLY step; 1st Timer = step 1 of 4) */}
        <div
          id="onboarding-stage-1"
          className={`stage-panel w-full flex flex-col items-center ${
            onboardingStage !== 1 ? 'stage-hidden' : ''
          }`}
        >
          <div className="daam-logo text-[48px] mb-2.5">Daam</div>
          <h2
            id="onboarding-welcome-heading"
            className="text-[22px] font-bold ink-primary tracking-[-0.025em] mb-1.5"
          >
            {isRepeater ? 'Welcome back to Daam.' : 'Welcome to Daam.'}
          </h2>
          <p
            id="onboarding-welcome-subtext"
            className="text-[14px] ink-secondary leading-relaxed font-normal mb-7"
          >
            {isRepeater ? (
              <>
                Your shopping engine is ready.
                <br />
                Jump right back into comparing deals.
              </>
            ) : (
              <>
                Your shopping engine.
                <br />
                One search, better deals.
              </>
            )}
          </p>

          <div className="w-full grid grid-cols-3 items-start mb-8 subtle-glass rounded-[22px] py-4 px-2">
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
                Search
                <br />
                across stores
              </span>
            </div>
            <div className="flex flex-col items-center px-2 border-x hairline-border">
              <svg
                className="w-5 h-5 ink-primary mb-2"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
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
                Compare
                <br />
                prices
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
                  d="M6 7h12l1 13H5L6 7z"
                />
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 7V5a3 3 0 016 0v2" />
              </svg>
              <span className="text-[12px] leading-snug ink-primary font-medium">
                Find the
                <br />
                best deal
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOnboardingContinue}
            className="btn-dark-pill w-full h-[46px] text-[14px]"
          >
            <span id="onboarding-cta-label">{isRepeater ? 'Enter Daam' : 'Continue'}</span>
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.1}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-5-5l5 5-5 5" />
            </svg>
          </button>
        </div>

        {/* STAGE 2: Install Daam Extension (1st Timer ONLY) */}
        <div
          id="onboarding-stage-2"
          className={`stage-panel w-full flex flex-col items-center ${
            onboardingStage !== 2 ? 'stage-hidden' : ''
          }`}
        >
          <div className="w-12 h-12 rounded-full subtle-glass flex items-center justify-center mb-4 ink-primary">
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
          <h2 className="text-[22px] font-bold ink-primary tracking-[-0.025em] mb-1.5">
            Install Daam Extension.
          </h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed mb-6">
            Add Daam to Chrome so live price comparisons appear automatically while you shop
            across Indian retailers.
          </p>

          <div className="w-full subtle-glass rounded-[20px] p-4 text-left space-y-2.5 mb-6 text-[13px] ink-primary">
            <div className="flex items-center gap-2.5">
              <span className="w-5 h-5 rounded-full btn-dark-pill !text-[10px] shrink-0 pointer-events-none">
                ✓
              </span>
              <span>Compares 16+ stores directly on product pages</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="w-5 h-5 rounded-full btn-dark-pill !text-[10px] shrink-0 pointer-events-none">
                ✓
              </span>
              <span>Syncs your Universal Cart &amp; PIN code locally</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="w-5 h-5 rounded-full btn-dark-pill !text-[10px] shrink-0 pointer-events-none">
                ✓
              </span>
              <span>Zero browsing trackers or sponsored rankings</span>
            </div>
          </div>

          <button
            type="button"
            onClick={installExtensionInOnboarding}
            className="btn-dark-pill w-full h-[46px] text-[14px]"
          >
            <span>Add to Chrome — Free</span>
            <span>→</span>
          </button>
        </div>

        {/* STAGE 3: Identity & User Classification (1st Timer ONLY) */}
        <form
          id="onboarding-stage-3"
          onSubmit={handleProfileSubmit}
          noValidate
          className={`stage-panel w-full text-left flex flex-col space-y-3.5 ${
            onboardingStage !== 3 ? 'stage-hidden' : ''
          }`}
        >
          <div>
            <h2 className="text-[22px] font-bold ink-primary tracking-[-0.025em] mb-1">
              Set up your Daam Pass.
            </h2>
            <p className="text-[13px] ink-secondary leading-relaxed">
              Personalize your local profile card before heading into the search engine.
            </p>
          </div>

          {profile.googleEmail ? (
            <div className="p-3 rounded-[18px] subtle-glass space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <GoogleMark className="w-3.5 h-3.5 ink-primary shrink-0" />
                  <span className="text-[12px] font-semibold ink-primary truncate">
                    {profile.googleEmail}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void disconnectGoogleAccount()}
                  className="text-[11px] font-medium ink-secondary hover:text-rose-500 cursor-pointer shrink-0"
                >
                  Sign out
                </button>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2 border-t hairline-border">
                <span className="text-[11px] ink-secondary">
                  Email me product &amp; price updates
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.emailUpdatesOptIn}
                  aria-label="Email me product and price updates"
                  onClick={toggleEmailUpdatesOptIn}
                  className="pill-switch"
                >
                  <span className="pill-switch-thumb" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={isGoogleSigningIn}
              onClick={() => void handleOnboardingGoogle()}
              className="btn-light-pill w-full h-[38px] text-[12.5px] font-semibold"
            >
              <GoogleMark className="w-3.5 h-3.5 ink-primary shrink-0" />
              <span>
                {isGoogleSigningIn ? 'Connecting...' : 'Continue with Google (optional)'}
              </span>
            </button>
          )}

          <div>
            <label
              htmlFor="onboarding-name"
              className="block text-[11.5px] font-medium ink-secondary mb-1"
            >
              Display Name <span className="ink-muted">*</span>
            </label>
            <input
              id="onboarding-name"
              type="text"
              required
              maxLength={48}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="e.g. Riya Sharma"
              className="w-full h-[40px] px-4 rounded-full subtle-glass text-[13px] font-medium ink-primary placeholder-[#868a96] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="onboarding-handle"
              className="block text-[11.5px] font-medium ink-secondary mb-1"
            >
              Username <span className="ink-muted">*</span>
            </label>
            <input
              id="onboarding-handle"
              type="text"
              required
              maxLength={32}
              value={handle}
              onChange={(e) => {
                setHandle(sanitizeHandleInput(e.target.value));
                if (formError) setFormError('');
              }}
              placeholder="@riya.sharma"
              className="w-full h-[40px] px-4 rounded-full subtle-glass text-[13px] font-medium ink-primary placeholder-[#868a96] focus:outline-none"
            />
            {handleCheck.status !== 'idle' && (
              <p
                className={`text-[11px] font-medium mt-1 px-2 ${
                  handleCheck.status === 'taken' || handleCheck.status === 'invalid'
                    ? 'text-rose-500'
                    : handleCheck.status === 'available'
                      ? 'text-[#16a34a]'
                      : 'ink-muted'
                }`}
              >
                {handleCheck.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="onboarding-bio"
              className="block text-[11.5px] font-medium ink-secondary mb-1"
            >
              Short Bio <span className="ink-muted">(optional)</span>
            </label>
            <input
              id="onboarding-bio"
              type="text"
              maxLength={100}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="What do you usually shop for?"
              className="w-full h-[40px] px-4 rounded-full subtle-glass text-[13px] font-medium ink-primary placeholder-[#868a96] focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-[11.5px] font-medium ink-secondary mb-1.5">
              How do you shop?
            </span>
            <div className="flex flex-wrap gap-1.5">
              {USER_CLASSIFICATIONS.map((option) => {
                const selected = classification === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setClassification(option)}
                    className={`h-[32px] px-3.5 text-[11.5px] ${
                      selected ? 'btn-dark-pill' : 'btn-light-pill'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          {formError && (
            <p className="text-[12px] text-rose-500 font-medium pt-0.5">{formError}</p>
          )}

          <button
            type="submit"
            disabled={!canContinueOnboarding}
            aria-disabled={!canContinueOnboarding}
            className={`btn-dark-pill w-full h-[46px] text-[14px] mt-1 ${
              !canContinueOnboarding ? 'opacity-50 !cursor-not-allowed' : ''
            }`}
          >
            <span>Save &amp; Continue</span>
            <span>→</span>
          </button>
        </form>

        {/* STAGE 4: Post-Install Confirmation (1st Timer ONLY) */}
        <div
          id="onboarding-stage-4"
          className={`stage-panel w-full text-left flex flex-col ${
            onboardingStage !== 4 ? 'stage-hidden' : ''
          }`}
        >
          <div className="w-10 h-10 rounded-full btn-dark-pill mb-4 pointer-events-none">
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
          <h2 className="text-[22px] font-bold ink-primary tracking-[-0.025em] mb-1.5">
            Thank you for installing Daam.
          </h2>
          <p className="text-[13.5px] ink-secondary leading-relaxed mb-5">
            You&apos;re all set. Open any product page or head into the Homepage to start
            comparing prices.
          </p>

          <div className="subtle-glass rounded-[20px] p-4 mb-6 flex items-start gap-3">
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
            <div className="text-[12.5px] leading-relaxed">
              <div className="font-semibold ink-primary mb-0.5">Pin Daam to your toolbar</div>
              <p className="ink-secondary">
                Click the Extensions icon in Chrome&apos;s top-right bar and pin Daam for
                one-click access.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={completeOnboarding}
            className="btn-dark-pill w-full h-[46px] text-[14px]"
          >
            <span>Continue</span>
            <span>→</span>
          </button>
        </div>
      </div>
    </div>
  );
}
