'use client';

export interface QuantityStepperProps {
  quantity: number;
  onIncrement: () => void;
  onDecrement: () => void;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  addLabel?: string;
  addButtonVariant?: 'light' | 'dark';
  className?: string;
  stopPropagation?: boolean;
}

/**
 * Reusable pill quantity stepper (`-` / label / `+`) with optional zero-state add button.
 */
export function QuantityStepper({
  quantity,
  onIncrement,
  onDecrement,
  size = 'md',
  label,
  addLabel = '+ Add to Cart',
  addButtonVariant = 'light',
  className = '',
  stopPropagation = false,
}: QuantityStepperProps) {
  const stop = (e: React.MouseEvent) => {
    if (stopPropagation) e.stopPropagation();
  };

  if (quantity <= 0) {
    const addPillClass =
      addButtonVariant === 'dark'
        ? 'btn-dark-pill flex-1 h-[44px] text-[13.5px] whitespace-nowrap'
        : size === 'sm'
          ? 'btn-light-pill w-full h-[38px] text-[13px] font-semibold'
          : size === 'lg'
            ? 'btn-light-pill flex-1 h-[44px] text-[13.5px] font-semibold whitespace-nowrap'
            : 'btn-light-pill h-[40px] w-[148px] text-[13px] font-semibold';

    return (
      <button
        type="button"
        onClick={(e) => {
          stop(e);
          onIncrement();
        }}
        className={`${addPillClass} ${className}`.trim()}
      >
        <span>{addLabel}</span>
      </button>
    );
  }

  const displayLabel =
    label ??
    (size === 'md' ? `${quantity} ${quantity === 1 ? 'unit' : 'units'}` : `${quantity} in cart`);

  const containerClass =
    size === 'sm'
      ? 'qty-stepper-pill w-full h-[38px]'
      : size === 'lg'
        ? 'qty-stepper-pill flex-1 h-[44px] px-1.5 min-w-0'
        : 'qty-stepper-pill h-[40px] w-[148px]';

  const btnClass = size === 'lg' ? 'qty-stepper-btn !w-8 !h-8' : 'qty-stepper-btn';
  const labelClass =
    size === 'sm'
      ? 'text-[12.5px] font-semibold px-2'
      : size === 'lg'
        ? 'text-[12.5px] font-semibold truncate px-1'
        : 'text-[13px] font-semibold px-2';

  return (
    <div onClick={stop} className={`${containerClass} ${className}`.trim()}>
      <button
        type="button"
        onClick={(e) => {
          stop(e);
          onDecrement();
        }}
        className={btnClass}
        aria-label="Decrease quantity"
      >
        −
      </button>
      <span className={labelClass}>{displayLabel}</span>
      <button
        type="button"
        onClick={(e) => {
          stop(e);
          onIncrement();
        }}
        className={btnClass}
        aria-label="Increase quantity"
      >
        +
      </button>
    </div>
  );
}
