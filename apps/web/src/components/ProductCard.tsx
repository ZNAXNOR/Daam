"use client";

import { useState } from "react";
import type { Product } from "@/lib/api";
import type { VerdictBadgeProps } from "@/lib/adapters/catalogAdapter";
import { cleanDisplayTitle, formatINR } from "@/lib/format";
import { QuantityStepper } from "@/components/QuantityStepper";

export interface ProductCardProps {
	product: Pick<Product, "id" | "name" | "variant" | "imageUrl">;
	minPrice: number;
	maxPrice: number;
	offerCount: number;
	marketplaceLabel?: string;
	mrp?: number | null;
	inStock?: boolean;
	verdict?: VerdictBadgeProps | null;
	cartQuantity?: number;
	isUpdatingCart?: boolean;
	onIncrementCart?: () => void;
	onDecrementCart?: () => void;
	onOpen: (triggerEl: HTMLElement) => void;
}

function CardThumbnail({
	product,
	displayName,
}: {
	product: ProductCardProps["product"];
	displayName: string;
}) {
	const [imgFailed, setImgFailed] = useState(false);

	if (product.imageUrl && !imgFailed) {
		return (
			<img
				src={product.imageUrl}
				alt={displayName}
				loading="lazy"
				onError={() => setImgFailed(true)}
				className="w-[144px] h-[144px] object-contain transition-transform duration-300 group-hover:scale-105"
			/>
		);
	}

	const initials = (displayName || product.variant || "DA")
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
 * Search results grid card with live verdict badge, price/MRP, and bottom pill `QuantityStepper`.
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
	cartQuantity = 0,
	isUpdatingCart = false,
	onIncrementCart,
	onDecrementCart,
	onOpen,
}: ProductCardProps) {
	const displayName = cleanDisplayTitle(product.name);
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

	return (
		<article
			onClick={(e) => onOpen(e.currentTarget)}
			className="liquid-glass liquid-glass-interactive rounded-[24px] p-4 flex flex-col justify-between cursor-pointer group min-w-0"
		>
			<div>
				<div className="relative subtle-glass rounded-[18px] h-[176px] flex items-center justify-center overflow-hidden p-2">
					<CardThumbnail
						key={product.imageUrl ?? product.id}
						product={product}
						displayName={displayName}
					/>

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
						{displayName}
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

			{onIncrementCart && onDecrementCart && (
				<QuantityStepper
					quantity={cartQuantity}
					size="sm"
					disabled={isUpdatingCart}
					onIncrement={onIncrementCart}
					onDecrement={onDecrementCart}
					className="mt-3.5"
					stopPropagation
				/>
			)}
		</article>
	);
}
