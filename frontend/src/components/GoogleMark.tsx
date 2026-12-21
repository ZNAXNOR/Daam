/**
 * Crisp monochrome Google "G" glyph matching Daam's pill button styling.
 */
export function GoogleMark({ className = 'w-4 h-4 shrink-0' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.8 12.23c0-.72-.06-1.42-.18-2.09H12v3.95h5.5a4.7 4.7 0 01-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.5z" />
      <path d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.97-3.46.97-2.66 0-4.92-1.8-5.73-4.21H2.86v2.64A10 10 0 0012 22z" />
      <path d="M6.27 13.73a6 6 0 010-3.46V7.63H2.86a10 10 0 000 8.74l3.41-2.64z" />
      <path d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 3 14.76 2 12 2a10 10 0 00-9.14 5.63l3.41 2.64c.81-2.41 3.07-4.21 5.73-4.21z" />
    </svg>
  );
}

