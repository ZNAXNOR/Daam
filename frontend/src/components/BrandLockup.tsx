import Link from 'next/link';

export interface BrandLockupProps {
  href?: string;
  onClick?: () => void;
  size?: 'sm' | 'lg';
  title?: string;
  className?: string;
}

/**
 * Playfair Display "Daam" wordmark centered above "Your shopping engine" tagline.
 */
export function BrandLockup({
  href,
  onClick,
  size = 'sm',
  title = 'Daam Home',
  className = '',
}: BrandLockupProps) {
  const logoSizeClass =
    size === 'lg' ? 'text-[44px] sm:text-[52px]' : 'text-[28px] sm:text-[30px]';
  const taglineSizeClass =
    size === 'lg' ? 'text-[12.5px] sm:text-[15px] mt-1' : 'text-[8.6px]';
  const baseClassName = `daam-brand-lockup shrink-0 text-center no-underline ${className}`.trim();

  const inner = (
    <>
      <span className={`daam-logo whitespace-nowrap ${logoSizeClass}`}>Daam</span>
      <span className={`daam-tagline ${taglineSizeClass}`}>Your shopping engine</span>
    </>
  );

  if (href) {
    return (
      <Link href={href} onClick={onClick} className={baseClassName} title={title}>
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClassName} title={title}>
        {inner}
      </button>
    );
  }

  return (
    <div className={`${baseClassName} !cursor-default`} title={title}>
      {inner}
    </div>
  );
}
