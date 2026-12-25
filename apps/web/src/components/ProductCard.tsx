"use client";

import { useState } from "react";
import type { Product } from "@/lib/api";
import type { VerdictBadgeProps } from "@/lib/adapters/catalogAdapter";
import { formatINR } from "@/lib/format";

export interface ProductCardProps {
	product: Pick<Product, "id" | "name" | "variant" | "imageUrl">;
	minPrice: number;
	maxPrice: number;
	offerCount: number;
	marketplaceLabel?: string;
	mrp?: number | null;
	inStock?: boolean;
	verdict?: VerdictBadgeProps | null;
	liked?: boolean;
	quantity?: number;
	onOpen: (triggerEl: HTMLElement) => void;
	onToggleWishlist?: () => void;
	onIncrementCart?: () => void;
	onDecrementCart?: () => void;
}

function CardThumbnail({ product }: { product: ProductCardProps["product"] }) {
	const [imgFailed, setImgFailed] = useState(false);

	if (product.imageUrl && !imgFailed) {
		return (
			<img
				src={product.imageUrl}
				alt={product.name}
				loading="lazy"
				onError={() => setImgFailed(true)}
				className="w-[144px] h-[144px] object-contain transition-transform duration-300 group-hover:scale-105"
			/>
		);
	}

	const initials = (product.name || product.variant || "DA")
		.trim()
		.slice(0, 2)
		.toUpperCase();

	return (
		<div className="flex w-[144px] h-[144px] items-center justify-center rounded-2xl bg-surface text-xl font-semibold tracking-wide text-ink-muted">
			{initials}
		</div>
	);
}

/**
 * Search results grid card supporting both multi-store and single-store Neon rows.
 */
export function ProductCard({
	product,
	minPrice,
	maxPrice,
	offerCount,
	marketplaceLabel,
	mrp,
	inStock = true,
	verdict = null,
	liked = false,
	quantity = 0,
	onOpen,
	onToggleWishlist,
	onIncrementCart,
	onDecrementCart,
}: ProductCardProps) {
	const hasValidMin = typeof minPrice === "number" && Number.isFinite(minPrice) && minPrice > 0;
	const hasRange =
		hasValidMin &&
		offerCount > 1 &&
		typeof maxPrice === "number" &&
		Number.isFinite(maxPrice) &&
		maxPrice > minPrice;
	const showMrp =
		hasValidMin &&
		typeof mrp === "number" &&
		Number.isFinite(mrp) &&
		mrp > minPrice;
	const discountPct = showMrp ? Math.round(((mrp! - minPrice) / mrp!) * 100) : 0;
	const showDiscount = discountPct >= 1 && discountPct <= 99;
	const badgeText =
		offerCount > 1
			? `${offerCount} stores`
			: marketplaceLabel || (offerCount === 1 ? "1 store" : "Tracked");
	const showCartControls = Boolean(onIncrementCart && onDecrementCart);

	return (
		<article
			onClick={(e) => onOpen(e.currentTarget)}
			className="liquid-glass liquid-glass-interactive rounded-[24px] p-4 flex flex-col justify-between cursor-pointer group min-w-0"
		>
			<div>
				<div className="relative subtle-glass rounded-[18px] h-[176px] flex items-center justify-center overflow-hidden p-2">
					<CardThumbnail key={product.imageUrl ?? product.id} product={product} />

					{onToggleWishlist && (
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
								fill={liked ? "#f43f5e" : "none"}
								stroke={liked ? "#f43f5e" : "currentColor"}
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
					)}

					<span className="absolute bottom-3 left-3 liquid-glass rounded-full px-3 py-1 text-[11px] font-medium ink-primary">
						{badgeText}
					</span>

					{verdict && (
						<span
							className={`absolute top-3 left-3 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${verdict.badgeClass}`}
						>
							{verdict.label}
						</span>
					)}
				</div>

				<div className="mt-3.5 px-1">
					<h3 className="text-[15px] font-semibold ink-primary leading-snug truncate">
						{product.name}
					</h3>
					<p className="text-[12px] ink-secondary font-normal mt-0.5 truncate">
						{product.variant}
						{!inStock ? " · Out of stock" : ""}
					</p>

					<div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
						{hasValidMin ? (
							<>
								<span className="text-[19px] font-bold ink-primary tracking-[-0.02em]">
									{formatINR(minPrice)}
								</span>
								{hasRange && (
									<span className="text-[12px] ink-muted">– {formatINR(maxPrice)}</span>
								)}
								{showMrp && (
									<span className="text-[12px] ink-muted line-through">
										{formatINR(mrp!)}
									</span>
								)}
								{showDiscount && (
									<span className="text-[11px] font-medium ink-secondary">
										({discountPct}% off)
									</span>
								)}
							</>
						) : (
							<span className="text-[13px] ink-muted">Price unavailable</span>
						)}
					</div>
				</div>
			</div>

			{showCartControls && (
				<div
					onClick={(e) => e.stopPropagation()}
					className="mt-3.5 flex items-center justify-end gap-2"
				>
					{quantity > 0 ? (
						<div className="qty-stepper-pill h-[34px] min-w-[96px]">
							<button
								type="button"
								onClick={onDecrementCart}
								className="qty-stepper-btn"
								aria-label="Decrease quantity"
							>
								−
							</button>
							<span className="px-2 text-[12.5px] font-semibold">{quantity}</span>
							<button
								type="button"
								onClick={onIncrementCart}
								className="qty-stepper-btn"
								aria-label="Increase quantity"
							>
								+
							</button>
						</div>
					) : (
						<button
							type="button"
							onClick={onIncrementCart}
							className="btn-light-pill h-[34px] px-4 text-[12px]"
						>
							+ Add
						</button>
					)}
				</div>
			)}
		</article>
	);
}
