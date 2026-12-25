'use client';

import type { Product } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { ProductArtwork } from './ProductArtwork';
import { QuantityStepper } from './QuantityStepper';

export interface ProductCardProps {
  product: Pick<Product, 'id' | 'name' | 'variant' | 'imageUrl' | 'svgId'>;
  minPrice: number;
  maxPrice: number;
  offerCount: number;
  liked: boolean;
  quantity: number;
  onOpen: (triggerEl: HTMLElement) => void;
  onToggleWishlist: () => void;
  onIncrementCart: () => void;
  onDecrementCart: () => void;
}

/**
 * Search results grid card composing `ProductArtwork` and `QuantityStepper`.
 */
export function ProductCard({
  product,
  minPrice,
  maxPrice,
  offerCount,
  liked,
  quantity,
  onOpen,
  onToggleWishlist,
  onIncrementCart,
  onDecrementCart,
}: ProductCardProps) {
  return (
    <article
      onClick={(e) => onOpen(e.currentTarget)}
      className="liquid-glass liquid-glass-interactive rounded-[24px] p-4 flex flex-col justify-between cursor-pointer group min-w-0"
    >
      <div>
        <div className="relative subtle-glass rounded-[18px] h-[176px] flex items-center justify-center overflow-hidden p-2">
          <ProductArtwork
            product={product}
            className="w-[144px] h-[144px] transition-transform duration-300 group-hover:scale-105"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist();
            }}
            className="absolute top-3 right-3 w-8 h-8 rounded-full liquid-glass flex items-center justify-center ink-primary hover:text-rose-500 transition cursor-pointer"
            aria-label="Save product"
          >
            <svg
              className="w-4 h-4"
              fill={liked ? '#f43f5e' : 'none'}
              stroke={liked ? '#f43f5e' : 'currentColor'}
              strokeWidth={1.9}
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 20.5s-7-4.35-7-9.5a4 4 0 017-2.6A4 4 0 0119 11c0 5.15-7 9.5-7 9.5z"
              />
            </svg>
          </button>
          <span className="absolute bottom-3 left-3 liquid-glass rounded-full px-3 py-1 text-[11px] font-medium ink-primary">
            {offerCount} stores
          </span>
        </div>

        <div className="mt-3.5 px-1">
          <h3 className="text-[15px] font-semibold ink-primary leading-snug truncate">
            {product.name}
          </h3>
          <p className="text-[12px] ink-secondary font-normal mt-0.5 truncate">
            {product.variant}
          </p>
          <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
            <span className="text-[19px] font-bold ink-primary tracking-[-0.02em]">
              {formatINR(minPrice)}
            </span>
            <span className="text-[12px] ink-muted">– {formatINR(maxPrice)}</span>
          </div>
        </div>
      </div>

      <QuantityStepper
        quantity={quantity}
        size="sm"
        onIncrement={onIncrementCart}
        onDecrement={onDecrementCart}
        className="mt-3.5"
        stopPropagation
      />
    </article>
  );
}
