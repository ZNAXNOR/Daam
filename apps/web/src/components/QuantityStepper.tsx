"use client";

import type React from "react";
import { MAX_CART_QUANTITY } from "@/src/lib/cart";

export interface QuantityStepperProps {
	quantity: number;
	onIncrement: () => void;
	onDecrement: () => void;
	size?: "sm" | "md" | "lg";
	label?: string;
	addLabel?: string;
	addButtonVariant?: "light" | "dark";
	disabled?: boolean;
	maxQuantity?: number;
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
	size = "md",
	label,
	addLabel = "+ Add to Cart",
	addButtonVariant = "light",
	disabled = false,
	maxQuantity = MAX_CART_QUANTITY,
	className = "",
	stopPropagation = false,
}: QuantityStepperProps) {
	const stop = (e: React.MouseEvent) => {
		if (stopPropagation) e.stopPropagation();
	};

	if (quantity <= 0) {
		const addPillClass =
			addButtonVariant === "dark"
				? "btn-dark-pill flex-1 h-[44px] text-[13.5px] whitespace-nowrap"
				: size === "sm"
					? "btn-light-pill w-full h-[38px] text-[13px] font-semibold"
					: size === "lg"
						? "btn-light-pill flex-1 h-[44px] text-[13.5px] font-semibold whitespace-nowrap"
						: "btn-light-pill h-[40px] w-[148px] text-[13px] font-semibold";

		return (
			<button
				type="button"
				disabled={disabled}
				onClick={(e) => {
					stop(e);
					if (disabled) return;
					onIncrement();
				}}
				className={`${addPillClass} disabled:opacity-50 disabled:cursor-not-allowed ${className}`.trim()}
			>
				<span>{addLabel}</span>
			</button>
		);
	}

	const displayLabel =
		label ??
		(size === "md"
			? `${quantity} ${quantity === 1 ? "unit" : "units"}`
			: `${quantity} in cart`);

	const containerClass =
		size === "sm"
			? "qty-stepper-pill w-full h-[38px]"
			: size === "lg"
				? "qty-stepper-pill flex-1 h-[44px] px-1.5 min-w-0"
				: "qty-stepper-pill h-[40px] w-[148px]";

	const btnClass = size === "lg" ? "qty-stepper-btn !w-8 !h-8" : "qty-stepper-btn";
	const labelClass =
		size === "sm"
			? "text-[12.5px] font-semibold px-2"
			: size === "lg"
				? "text-[12.5px] font-semibold truncate px-1"
				: "text-[13px] font-semibold px-2";

	return (
		<div
			onClick={stop}
			className={`${containerClass} ${disabled ? "opacity-75" : ""} ${className}`.trim()}
		>
			<button
				type="button"
				disabled={disabled}
				onClick={(e) => {
					stop(e);
					if (disabled) return;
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
				disabled={disabled || quantity >= maxQuantity}
				onClick={(e) => {
					stop(e);
					if (disabled || quantity >= maxQuantity) return;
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
