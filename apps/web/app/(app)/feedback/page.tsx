'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { submitFeedbackRecord } from '@/lib/api';
import { DAAM_FEEDBACK_KEY } from '@/lib/config';
import { useDaam } from '@/context/DaamContext';

const FEEDBACK_REASONS = [
  { value: 'Missing stores I use', label: 'Missing stores I use' },
  { value: 'Prices did not match checkout', label: "Prices didn't match checkout" },
  { value: 'Too slow or buggy', label: 'Too slow or buggy' },
  { value: 'Did not use it often', label: "Didn't use it often" },
  { value: 'Other', label: 'Other' },
] as const;

export default function FeedbackPage() {
  const { showToast } = useDaam();
  const commentRef = useRef<HTMLTextAreaElement>(null);

  const [selectedReason, setSelectedReason] = useState<string>('');
  const [comment, setComment] = useState<string>('');
  const [showError, setShowError] = useState<boolean>(false);
  const [submittedStorage, setSubmittedStorage] = useState<'api' | 'device' | 'session' | null>(
    null,
  );

  const handleSelectReason = (reason: string) => {
    const isDeselecting = selectedReason === reason;
    setSelectedReason(isDeselecting ? '' : reason);
    setShowError(false);
    if (!isDeselecting && reason === 'Other') {
      commentRef.current?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const note = comment.trim();
    if (!selectedReason && !note) {
      setShowError(true);
      showToast('Please select a reason or add a brief note');
      return;
    }

    const res = submitFeedbackRecord(
      {
        reason: selectedReason || 'Custom note',
        note,
        submittedAt: new Date().toISOString(),
      },
      DAAM_FEEDBACK_KEY,
    );
    setSubmittedStorage(res.storage);
    showToast('Thank you — feedback recorded');
  };

  const handleReset = () => {
    setSelectedReason('');
    setComment('');
    setShowError(false);
    setSubmittedStorage(null);
  };

  return (
    <main
      id="view-feedback"
      className="view-section flex-1 flex flex-col items-center justify-center w-full max-w-[540px] mx-auto px-6 py-12"
    >
      <div className="liquid-glass-strong w-full rounded-[28px] p-8 sm:p-9">
        {submittedStorage === null ? (
          <form id="feedback-survey-form" onSubmit={handleSubmit} noValidate>
            <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.03em] ink-primary mb-1.5">
              Why did you uninstall Daam?
            </h1>
            <p className="text-[14px] ink-secondary leading-relaxed mb-6">
              One quick answer helps us improve price coverage and speed.
            </p>

            <div className="space-y-2 mb-5">
              {FEEDBACK_REASONS.map((item) => {
                const isSelected = selectedReason === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => handleSelectReason(item.value)}
                    className={`feedback-reason-pill btn-light-pill w-full !justify-between h-[42px] px-5 text-[13.5px] ${
                      isSelected ? 'active-glass-box font-semibold' : ''
                    }`}
                  >
                    <span>{item.label}</span>
                    <span
                      style={{
                        backgroundColor: isSelected ? 'var(--btn-primary-bg)' : 'transparent',
                        color: isSelected ? 'var(--btn-primary-fg)' : 'inherit',
                        borderColor: isSelected
                          ? 'var(--btn-primary-bg)'
                          : 'var(--border-hairline)',
                      }}
                      className="reason-dot w-4 h-4 rounded-full border flex items-center justify-center text-[10px]"
                    >
                      {isSelected ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mb-3">
              <textarea
                ref={commentRef}
                id="feedback-comment"
                rows={3}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  setShowError(false);
                }}
                placeholder="Optional note..."
                className="w-full rounded-[20px] subtle-glass p-4 text-[13.5px] ink-primary placeholder-[#868a96] focus:outline-none"
              />
            </div>

            {showError && (
              <p id="feedback-error-msg" className="text-[12.5px] text-rose-500 font-medium mb-4">
                Please select a reason or share a short note before submitting.
              </p>
            )}

            <div className="flex items-center justify-between gap-3 pt-2">
              <Link href="/search" className="text-[13px] font-medium ink-secondary hover:underline">
                Skip
              </Link>
              <button type="submit" className="btn-dark-pill h-[42px] px-6 text-[13.5px]">
                <span>Submit</span>
              </button>
            </div>
          </form>
        ) : (
          <div id="feedback-confirmation" className="text-center py-6">
            <div className="w-11 h-11 rounded-full btn-dark-pill mx-auto mb-4 pointer-events-none">
              ✓
            </div>
            <h2 className="text-[20px] font-bold tracking-[-0.02em] ink-primary mb-1.5">
              Thanks for the feedback.
            </h2>
            <p id="feedback-confirmation-text" className="text-[14px] ink-secondary mb-6">
              {submittedStorage === 'device'
                ? 'Your response has been saved locally on this device.'
                : 'Your response has been recorded for this session.'}
            </p>
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleReset}
                className="btn-light-pill h-[40px] px-4 text-[12.5px]"
              >
                Send another
              </button>
              <Link href="/search" className="btn-dark-pill h-[40px] px-5 text-[13px] no-underline">
                Go to Homepage
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

