'use client';

import { GoogleMark } from './GoogleMark';
import { PillSwitch } from './PillSwitch';

export interface GoogleAccountCardProps {
  email: string;
  emailUpdatesOptIn: boolean;
  isSigningIn: boolean;
  onConnect: () => void | Promise<void>;
  onDisconnect: () => void | Promise<void>;
  onToggleEmailUpdates: () => void;
  connectLabel?: string;
  variant?: 'profile' | 'onboarding';
}

/**
 * Reusable optional Google Sign-In button or signed-in email card with opt-in updates switch.
 */
export function GoogleAccountCard({
  email,
  emailUpdatesOptIn,
  isSigningIn,
  onConnect,
  onDisconnect,
  onToggleEmailUpdates,
  connectLabel,
  variant = 'profile',
}: GoogleAccountCardProps) {
  const isOnboarding = variant === 'onboarding';

  if (email) {
    return (
      <div
        className={
          isOnboarding
            ? 'p-3 rounded-[18px] subtle-glass space-y-2.5'
            : 'p-3.5 rounded-[20px] subtle-glass space-y-3'
        }
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <GoogleMark className="w-3.5 h-3.5 ink-primary shrink-0" />
            <span className="text-[12px] font-semibold ink-primary truncate">{email}</span>
          </div>
          <button
            type="button"
            onClick={() => void onDisconnect()}
            className={
              isOnboarding
                ? 'text-[11px] font-medium ink-secondary hover:text-rose-500 cursor-pointer shrink-0'
                : 'btn-light-pill h-[26px] px-2.5 text-[11px] font-medium shrink-0 hover:text-rose-500'
            }
          >
            Sign out
          </button>
        </div>
        <div
          className={`flex items-center justify-between gap-3 ${
            isOnboarding ? 'pt-2' : 'pt-2.5'
          } border-t hairline-border`}
        >
          <span
            className={
              isOnboarding
                ? 'text-[11px] ink-secondary'
                : 'text-[11.5px] ink-secondary leading-snug'
            }
          >
            Email me product &amp; price updates
          </span>
          <PillSwitch
            checked={emailUpdatesOptIn}
            onToggle={onToggleEmailUpdates}
            ariaLabel="Email me product and price updates"
          />
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={isSigningIn}
      onClick={() => void onConnect()}
      className="btn-light-pill w-full h-[38px] text-[12.5px] font-semibold"
    >
      <GoogleMark className="w-3.5 h-3.5 ink-primary shrink-0" />
      <span>
        {isSigningIn
          ? 'Connecting...'
          : (connectLabel ?? (isOnboarding ? 'Continue with Google (optional)' : 'Continue with Google'))}
      </span>
    </button>
  );
}
