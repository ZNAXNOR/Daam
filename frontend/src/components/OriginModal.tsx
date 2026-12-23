'use client';

import React, { useEffect, useState } from 'react';

interface OriginModalProps {
  id: string;
  isOpen: boolean;
  triggerEl: HTMLElement | null;
  onClose: () => void;
  zClass?: string;
  overlayClassName?: string;
  panelClassName: string;
  children: React.ReactNode;
}

/**
 * Origin-aware smartphone-style modal wrapper matching the exact enter/exit geometry
 * and CSS transition timing (`--origin-dx`, `--origin-dy`, `--origin-scale`) of the HTML build.
 */
export function OriginModal({
  id,
  isOpen,
  triggerEl,
  onClose,
  zClass = 'z-50',
  overlayClassName = 'p-4',
  panelClassName,
  children,
}: OriginModalProps) {
  const [mounted, setMounted] = useState(false);
  const [animOpen, setAnimOpen] = useState(false);
  const [originStyle, setOriginStyle] = useState<React.CSSProperties>({});

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (isOpen) {
      if (triggerEl && typeof triggerEl.getBoundingClientRect === 'function') {
        const rect = triggerEl.getBoundingClientRect();
        const cx = window.innerWidth / 2;
        const cy = window.innerHeight / 2;
        const ox = rect.left + rect.width / 2;
        const oy = rect.top + rect.height / 2;
        setOriginStyle({
          ['--origin-dx' as string]: `${Math.round(ox - cx)}px`,
          ['--origin-dy' as string]: `${Math.round(oy - cy)}px`,
          ['--origin-scale' as string]: '0.78',
        });
      } else {
        setOriginStyle({
          ['--origin-dx' as string]: '0px',
          ['--origin-dy' as string]: '18px',
          ['--origin-scale' as string]: '0.94',
        });
      }
      setMounted(true);
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setAnimOpen(true);
        });
      });
    } else if (mounted) {
      if (triggerEl && document.body.contains(triggerEl)) {
        const rect = triggerEl.getBoundingClientRect();
        const cx = window.innerWidth / 2;
        const cy = window.innerHeight / 2;
        const ox = rect.left + rect.width / 2;
        const oy = rect.top + rect.height / 2;
        setOriginStyle({
          ['--origin-dx' as string]: `${Math.round(ox - cx)}px`,
          ['--origin-dy' as string]: `${Math.round(oy - cy)}px`,
          ['--origin-scale' as string]: '0.78',
        });
      }
      setAnimOpen(false);
      timer = setTimeout(() => {
        setMounted(false);
      }, 280);
    }

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (timer) clearTimeout(timer);
    };
  }, [isOpen, mounted, triggerEl]);

  if (!mounted) return null;

  return (
    <div
      id={id}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 ${zClass} flex items-center justify-center ${overlayClassName} modal-backdrop ${animOpen ? 'is-open' : ''}`}
    >
      <div className={panelClassName} style={originStyle}>
        {children}
      </div>
    </div>
  );
}

