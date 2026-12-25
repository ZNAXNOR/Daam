'use client';

import { useDaam } from '@/context/DaamContext';

export function Toast() {
  const { toastMessage, toastVisible } = useDaam();

  return (
    <div
      id="daam-toast"
      role="status"
      aria-live="polite"
      style={{
        opacity: toastVisible ? 1 : 0,
        transform: toastVisible ? 'translateY(0)' : 'translateY(8px)',
      }}
      className="fixed bottom-6 right-6 z-[80] pointer-events-none transition-all duration-200 btn-dark-pill px-4 py-2.5 text-[12.5px] font-medium flex items-center gap-2.5 shadow-lg"
    >
      <span className="w-2 h-2 rounded-full bg-[#22c55e] shrink-0" />
      <span id="daam-toast-message">{toastMessage}</span>
    </div>
  );
}

