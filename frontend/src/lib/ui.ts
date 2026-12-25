/**
 * Shared UI micro-interaction and input sanitization helpers.
 * Kept framework-agnostic so components stay portable across apps.
 */

/**
 * Triggers a short horizontal micro-shake animation on empty search submission.
 * Respects `prefers-reduced-motion` and focuses the search input.
 */
export function triggerEmptyShake(
  formEl: HTMLFormElement | null,
  inputEl: HTMLInputElement | null,
): void {
  if (inputEl) inputEl.focus();
  if (!formEl) return;

  formEl.classList.remove('search-shake');
  // Force reflow so re-applying the CSS animation class restarts cleanly.
  void formEl.offsetWidth;

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion && typeof formEl.animate === 'function') {
    formEl.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-6px)' },
        { transform: 'translateX(6px)' },
        { transform: 'translateX(-4px)' },
        { transform: 'translateX(4px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 360, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' },
    );
  } else if (!reduceMotion) {
    requestAnimationFrame(() => formEl.classList.add('search-shake'));
  }
}

/**
 * Normalizes a user-typed `@username` handle: lowercase, no spaces, allowed `[a-z0-9._-]`.
 */
export function sanitizeHandleInput(raw: string): string {
  const cleaned = raw
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]/g, '');
  return cleaned ? `@${cleaned}` : '';
}
