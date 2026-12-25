'use client';

import { useEffect, useState } from 'react';
import { checkUsernameAvailability } from '@/lib/api';

export type HandleCheckStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

export interface UseUsernameAvailabilityResult {
  status: HandleCheckStatus;
  message: string;
}

/**
 * Debounced live `@username` availability checker backed by `checkUsernameAvailability()`.
 */
export function useUsernameAvailability(
  rawHandle: string,
  options?: { currentHandle?: string; enabled?: boolean; debounceMs?: number },
): UseUsernameAvailabilityResult {
  const enabled = options?.enabled ?? true;
  const currentHandle = options?.currentHandle ?? '';
  const debounceMs = options?.debounceMs ?? 300;

  const [state, setState] = useState<UseUsernameAvailabilityResult>({
    status: 'idle',
    message: '',
  });

  useEffect(() => {
    if (!enabled) {
      setState({ status: 'idle', message: '' });
      return;
    }

    const clean = rawHandle.trim().replace(/^@+/, '').toLowerCase();
    const cleanCurrent = currentHandle.trim().replace(/^@+/, '').toLowerCase();

    if (!clean) {
      setState({ status: 'idle', message: '' });
      return;
    }

    if (cleanCurrent && clean === cleanCurrent) {
      setState({ status: 'available', message: '✓ Current handle' });
      return;
    }

    if (clean.length < 2) {
      setState({ status: 'invalid', message: 'Minimum 2 characters' });
      return;
    }

    if (!/^[a-z0-9._-]+$/.test(clean)) {
      setState({ status: 'invalid', message: 'Use letters, numbers, ., _, or -' });
      return;
    }

    let cancelled = false;
    setState({ status: 'checking', message: 'Checking...' });

    const timer = setTimeout(() => {
      void checkUsernameAvailability(clean, cleanCurrent)
        .then((res) => {
          if (cancelled) return;
          if (res.available) {
            setState({ status: 'available', message: '✓ Available' });
          } else {
            setState({ status: 'taken', message: `✕ ${res.reason || 'Already taken'}` });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setState({ status: 'invalid', message: 'Could not verify handle' });
          }
        });
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentHandle, debounceMs, enabled, rawHandle]);

  return state;
}

