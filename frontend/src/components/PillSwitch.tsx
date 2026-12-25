'use client';

export interface PillSwitchProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
  id?: string;
  className?: string;
}

/**
 * Accessible sliding pill toggle switch matching Daam's monochrome liquid-glass design.
 */
export function PillSwitch({
  checked,
  onToggle,
  ariaLabel,
  id,
  className = '',
}: PillSwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onToggle}
      className={className ? `pill-switch ${className}` : 'pill-switch'}
    >
      <span className="pill-switch-thumb" />
    </button>
  );
}
