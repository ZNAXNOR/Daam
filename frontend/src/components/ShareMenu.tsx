'use client';

import { useEffect, useRef, useState } from 'react';
import { copyToClipboardSafe } from '@/lib/format';

export interface ShareMenuProps {
  shareUrl: string;
  title: string;
  text: string;
  onCopied?: (success: boolean) => void;
  buttonId?: string;
}

/**
 * Liquid-glass Share button with popover menu (Copy link, WhatsApp, X)
 * and native Web Share API fallback on touch-only mobile viewports.
 */
export function ShareMenu({
  shareUrl,
  title,
  text,
  onCopied,
  buttonId = 'modal-share-button',
}: ShareMenuProps) {
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset popover state whenever the shared target URL changes.
  useEffect(() => {
    setShareOpen(false);
    setCopiedLink(false);
  }, [shareUrl]);

  useEffect(() => {
    if (!shareOpen) return;
    const onDocClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (wrapperRef.current && target && !wrapperRef.current.contains(target)) {
        setShareOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShareOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [shareOpen]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const resolveUrl = () => {
    if (/^https?:\/\//i.test(shareUrl)) return shareUrl;
    if (typeof window !== 'undefined') return `${window.location.origin}${shareUrl}`;
    return shareUrl;
  };

  const handleShareTrigger = async () => {
    const resolved = resolveUrl();
    // Only invoke the native OS share sheet on true touch-only mobile viewports.
    const isTouchOnlyMobile =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: coarse) and (hover: none)').matches &&
      window.innerWidth <= 768;

    if (
      isTouchOnlyMobile &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({ title, text, url: resolved });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    setShareOpen((prev) => !prev);
  };

  const handleCopyLink = async () => {
    const ok = await copyToClipboardSafe(resolveUrl());
    onCopied?.(ok);
    if (ok) {
      setCopiedLink(true);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => {
        setCopiedLink(false);
        setShareOpen(false);
      }, 1400);
    }
  };

  const handleShareWhatsApp = () => {
    const message = `${text}: ${resolveUrl()}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
    setShareOpen(false);
  };

  const handleShareX = () => {
    window.open(
      `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(resolveUrl())}`,
      '_blank',
      'noopener,noreferrer',
    );
    setShareOpen(false);
  };

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button
        type="button"
        id={buttonId}
        onClick={() => void handleShareTrigger()}
        className={`btn-light-pill w-[44px] h-[44px] !p-0 ${
          shareOpen ? 'active-glass-box' : ''
        }`}
        title="Share product link"
        aria-label="Share product link"
        aria-haspopup="menu"
        aria-expanded={shareOpen}
      >
        <svg
          className="w-4 h-4 ink-primary"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle cx="18" cy="5" r="2.75" />
          <circle cx="6" cy="12" r="2.75" />
          <circle cx="18" cy="19" r="2.75" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 10.7l7-4.4M8.5 13.3l7 4.4" />
        </svg>
      </button>

      {shareOpen && (
        <div
          role="menu"
          aria-label="Share options"
          className="absolute bottom-[54px] left-0 sm:left-1/2 sm:-translate-x-1/2 w-[176px] rounded-[20px] liquid-glass-strong p-1.5 z-40 space-y-0.5 text-left"
          style={{
            background: 'var(--popover-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleCopyLink()}
            className="w-full h-[34px] px-3 rounded-full flex items-center gap-2.5 text-[12.5px] font-medium ink-primary hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
          >
            {copiedLink ? (
              <>
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                <span className="font-semibold">✓ Copied</span>
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5 ink-secondary shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="9" y="9" width="11" height="11" rx="2" />
                  <path strokeLinecap="round" d="M5 15V6a2 2 0 012-2h9" />
                </svg>
                <span>Copy link</span>
              </>
            )}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleShareWhatsApp}
            className="w-full h-[34px] px-3 rounded-full flex items-center gap-2.5 text-[12.5px] font-medium ink-primary hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 ink-secondary shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 11.5a8.4 8.4 0 01-12.5 7.3L3 20l1.3-5.3A8.4 8.4 0 1121 11.5z" />
            </svg>
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleShareX}
            className="w-full h-[34px] px-3 rounded-full flex items-center gap-2.5 text-[12.5px] font-medium ink-primary hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 ink-secondary shrink-0" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18.244 2H21.5l-7.11 8.126L22.75 22h-6.54l-5.12-6.695L5.23 22H1.97l7.61-8.698L1.5 2h6.71l4.63 6.122L18.244 2zm-1.14 18.04h1.804L7.23 3.857H5.294L17.104 20.04z" />
            </svg>
            <span>X</span>
          </button>
        </div>
      )}
    </div>
  );
}
