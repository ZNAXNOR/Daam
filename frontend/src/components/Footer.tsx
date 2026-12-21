'use client';

import Link from 'next/link';
import { useDaam } from '@/context/DaamContext';

export function Footer() {
  const { openWelcomeFlow } = useDaam();

  return (
    <footer className="w-full max-w-[1380px] mx-auto px-6 sm:px-8 py-5 flex flex-wrap items-center justify-end gap-3 text-[12px] ink-muted border-t hairline-border mt-auto">
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/" className="hover:underline">
          Homepage
        </Link>
        <button
          type="button"
          onClick={() => openWelcomeFlow('first-time')}
          className="hover:underline cursor-pointer"
        >
          1st Timer
        </button>
        <button
          type="button"
          onClick={() => openWelcomeFlow('repeater')}
          className="hover:underline cursor-pointer"
        >
          Repeater
        </button>
        <Link href="/feedback" className="hover:underline">
          Feedback
        </Link>
        <a
          href="https://github.com"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:underline"
        >
          GitHub
        </a>
      </div>
    </footer>
  );
}

