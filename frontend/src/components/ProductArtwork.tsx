'use client';

import { useEffect, useState } from 'react';
import type { Product } from '@/lib/api';

interface ProductArtworkProps {
  product: Pick<Product, 'name' | 'imageUrl' | 'svgId'>;
  className?: string;
}

/**
 * Displays a real product image URL when provided by the backend API,
 * gracefully falling back to the inline vector SVG symbol if missing or failed.
 */
export function ProductArtwork({ product, className = 'w-[144px] h-[144px]' }: ProductArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [product.imageUrl]);

  if (product.imageUrl && !imgFailed) {
    return (
      // Plain <img> ensures arbitrary retailer CDN image URLs work with immediate SVG fallback on error.
      <img
        src={product.imageUrl}
        alt={product.name}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`${className} object-contain`}
      />
    );
  }

  return (
    <svg className={className} viewBox="0 0 105 102" aria-hidden="true">
      <use href={`#${product.svgId}`} />
    </svg>
  );
}

