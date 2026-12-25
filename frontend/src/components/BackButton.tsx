import Link from 'next/link';

export interface BackButtonProps {
  href?: string;
  onClick?: () => void;
  label: string;
  variant?: 'light' | 'dark';
  className?: string;
  labelClassName?: string;
}

/**
 * Reusable pill back-navigation link or button with left arrow icon.
 */
export function BackButton({
  href,
  onClick,
  label,
  variant = 'light',
  className = '',
  labelClassName,
}: BackButtonProps) {
  const pillClass =
    variant === 'dark'
      ? 'btn-dark-pill h-[38px] px-4 text-[13px] flex items-center gap-2 no-underline'
      : 'btn-light-pill h-[38px] px-4 text-[13px] font-medium flex items-center gap-2 no-underline';
  const combinedClass = className ? `${pillClass} ${className}` : pillClass;

  const content = (
    <>
      <svg
        className="w-4 h-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m6-6l-6 6 6 6" />
      </svg>
      <span className={labelClassName}>{label}</span>
    </>
  );

  if (href) {
    return (
      <Link href={href} onClick={onClick} className={combinedClass}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={combinedClass}>
      {content}
    </button>
  );
}
