"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProductDetailResponse } from "@daam/contracts";
import { AlertCircle, X } from "lucide-react";
import { fetchCatalogProductDetail } from "@/lib/api";
import { OriginModal } from "@/components/OriginModal";
import { ProductDetailCard } from "@/components/product/ProductDetailView";
import { Skeleton } from "@/src/components/ui/skeleton";

export interface ProductQuickModalProps {
	isOpen: boolean;
	asinOrId: string | null;
	productId: number | null;
	triggerEl: HTMLElement | null;
	onClose: () => void;
	cartQuantity: number;
	isUpdatingCart: boolean;
	onIncrementCart: () => void;
	onDecrementCart: () => void;
}

function QuickModalSkeleton({ onClose }: { onClose: () => void }) {
	return (
		<div className="liquid-glass-strong product-modal-panel origin-modal-panel relative rounded-[28px] p-5 sm:p-6">
			<button
				type="button"
				onClick={onClose}
				className="btn-light-pill absolute top-4 right-4 w-9 h-9 !p-0 text-[14px] z-10"
				aria-label="Close product details"
			>
				<X className="size-4" aria-hidden="true" />
			</button>

			<div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-6 items-stretch">
				<div className="flex flex-col gap-5 min-w-0">
					<div className="grid grid-cols-1 sm:grid-cols-[160px_minmax(0,1fr)] gap-5 items-start">
						<div className="flex flex-col items-center gap-2">
							<Skeleton className="w-full max-w-[160px] h-[160px] rounded-[20px]" />
							<Skeleton className="h-6 w-28 rounded-full" />
						</div>

						<div className="flex flex-col gap-3">
							<Skeleton className="h-6 w-4/5" />
							<Skeleton className="h-4 w-1/2" />
							<Skeleton className="h-7 w-40 rounded-full mt-1" />
							<div className="grid grid-cols-2 gap-4 pt-3.5 mt-1 border-t hairline-border">
								<Skeleton className="h-11 w-28" />
								<Skeleton className="h-9 w-24" />
							</div>
						</div>
					</div>

					<div className="border-t hairline-border pt-4">
						<Skeleton className="h-[155px] w-full rounded-xl" />
					</div>
				</div>

				<div className="relative flex flex-col justify-between gap-4 lg:pl-6 min-w-0">
					<span
						aria-hidden="true"
						className="pointer-events-none hidden lg:block absolute left-0 top-2 bottom-2 w-px bg-gradient-to-b from-transparent via-[var(--border-hairline)] to-transparent"
					/>
					<div className="space-y-2 pr-9">
						<Skeleton className="h-4 w-28" />
						<Skeleton className="h-12 w-full rounded-[18px]" />
						<Skeleton className="h-12 w-full rounded-[18px]" />
						<Skeleton className="h-12 w-full rounded-[18px]" />
					</div>
					<div className="flex items-center gap-2 pt-1">
						<Skeleton className="h-[44px] w-[44px] rounded-full shrink-0" />
						<Skeleton className="h-[44px] flex-1 rounded-full" />
					</div>
				</div>
			</div>
		</div>
	);
}

/**
 * Origin-aware quick-view modal on `/results` that fetches live `ProductDetailResponse`
 * and renders the 2-column `ProductDetailCard`.
 */
export function ProductQuickModal({
	isOpen,
	asinOrId,
	triggerEl,
	onClose,
	cartQuantity,
	isUpdatingCart,
	onIncrementCart,
	onDecrementCart,
}: ProductQuickModalProps) {
	const [detail, setDetail] = useState<ProductDetailResponse | null>(null);
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const loadDetail = useCallback(async (id: string) => {
		setIsLoading(true);
		setError(null);
		setDetail(null);
		const result = await fetchCatalogProductDetail(id);
		if (!result) {
			setError("Unable to load full store comparison for this product.");
			setIsLoading(false);
			return;
		}
		setDetail(result);
		setIsLoading(false);
	}, []);

	useEffect(() => {
		if (!isOpen || !asinOrId) return;
		let cancelled = false;
		setIsLoading(true);
		setError(null);
		setDetail(null);

		void fetchCatalogProductDetail(asinOrId).then((result) => {
			if (cancelled) return;
			if (!result) {
				setError("Unable to load full store comparison for this product.");
			} else {
				setDetail(result);
			}
			setIsLoading(false);
		});

		return () => {
			cancelled = true;
		};
	}, [asinOrId, isOpen]);

	return (
		<OriginModal
			id="product-modal-overlay"
			isOpen={isOpen && Boolean(asinOrId)}
			triggerEl={triggerEl}
			onClose={onClose}
			overlayClassName="p-4 sm:p-6"
			panelClassName="contents"
		>
			{isLoading ? (
				<QuickModalSkeleton onClose={onClose} />
			) : error || !detail ? (
				<div className="liquid-glass-strong origin-modal-panel relative w-full max-w-[440px] rounded-[28px] p-7 text-center">
					<button
						type="button"
						onClick={onClose}
						className="btn-light-pill absolute top-4 right-4 w-9 h-9 !p-0"
						aria-label="Close product details"
					>
						<X className="size-4" aria-hidden="true" />
					</button>
					<AlertCircle className="size-8 mx-auto mb-3 text-negative" aria-hidden="true" />
					<p className="text-sm font-medium ink-primary">
						{error || "Product details could not be loaded."}
					</p>
					<div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
						{asinOrId && (
							<button
								type="button"
								onClick={() => void loadDetail(asinOrId)}
								className="btn-light-pill h-[38px] px-4 text-[13px] font-semibold"
							>
								Retry
							</button>
						)}
						<button
							type="button"
							onClick={onClose}
							className="btn-dark-pill h-[38px] px-4 text-[13px]"
						>
							Close
						</button>
					</div>
				</div>
			) : (
				<ProductDetailCard
					detail={detail}
					standalone={false}
					onClose={onClose}
					cartQuantity={cartQuantity}
					isUpdatingCart={isUpdatingCart}
					onIncrementCart={onIncrementCart}
					onDecrementCart={onDecrementCart}
				/>
			)}
		</OriginModal>
	);
}
