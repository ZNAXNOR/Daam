"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
	StorePlatformSchema,
	type MiniVerdict,
	type ProductDetailResponse,
	type StorePlatform,
	type TimeframeKey,
} from "@daam/contracts";
import { ArrowRight, ExternalLink, X } from "lucide-react";
import { fetchProductVerdicts } from "@/lib/api";
import { authClient } from "@/src/lib/auth/client";
import {
	CART_UPDATED_EVENT,
	dispatchCartUpdated,
	MAX_CART_QUANTITY,
	type CartItemDto,
} from "@/src/lib/cart";
import {
	productDetailToViewProps,
	verdictToBadgeProps,
} from "@/lib/adapters/catalogAdapter";
import { cleanDisplayTitle, formatINR } from "@/lib/format";
import { PriceHistoryChart } from "@/components/PriceHistoryChart";
import { QuantityStepper } from "@/components/QuantityStepper";
import { ShareMenu } from "@/components/ShareMenu";

const TIMEFRAMES: readonly TimeframeKey[] = ["1M", "3M", "6M", "1Y"];

const DISPLAY_TO_PLATFORM: Record<string, StorePlatform> = {
	amazon: "amazon_in",
	"amazon now": "amazon_now",
	"amazon us": "amazon_com",
	flipkart: "flipkart",
	"flipkart minutes": "flipkart_minutes",
	blinkit: "blinkit",
	zepto: "zepto",
	"swiggy instamart": "instamart",
	instamart: "instamart",
	bigbasket: "bigbasket",
	"bb now": "bbnow",
	bbnow: "bbnow",
	snapdeal: "snapdeal",
	"tata 1mg": "tata_1mg",
	"tata 1mg labs": "tata_1mg_labs",
	pharmeasy: "pharmeasy",
	"pharmeasy diagnostics": "pharmeasy_labs",
	truemeds: "truemeds",
	"truemeds labs": "truemeds_labs",
	netmeds: "netmeds",
	orangelabs: "orange_health",
	"orange health": "orange_health",
	walmart: "walmart",
	target: "target",
};

function resolveStorePlatform(rawMarketplace: string): StorePlatform | null {
	const direct = StorePlatformSchema.safeParse(rawMarketplace.trim().toLowerCase());
	if (direct.success) return direct.data;
	return DISPLAY_TO_PLATFORM[rawMarketplace.trim().toLowerCase()] ?? null;
}

function hasValidPrice(price: number | null | undefined): price is number {
	return typeof price === "number" && Number.isFinite(price) && price > 0;
}

function getSafeExternalUrl(raw: string | null | undefined): string | null {
	if (!raw) return null;
	try {
		const parsed = new URL(raw);
		if (parsed.protocol === "http:" || parsed.protocol === "https:") {
			return parsed.toString();
		}
		return null;
	} catch {
		return null;
	}
}

function formatUpdatedAt(iso: string | null | undefined): string | null {
	if (!iso) return null;
	const ms = Date.parse(iso);
	if (!Number.isFinite(ms)) return null;
	return new Date(ms).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}

function ProductArtwork({
	imageUrl,
	fallbackLabel,
}: {
	imageUrl: string | null;
	fallbackLabel: string;
}) {
	const [errored, setErrored] = useState(false);

	if (!imageUrl || errored) {
		return (
			<div className="flex w-[132px] h-[132px] items-center justify-center rounded-2xl bg-surface text-2xl font-semibold tracking-wide text-ink-muted">
				{fallbackLabel.slice(0, 2).toUpperCase()}
			</div>
		);
	}

	return (
		<img
			src={imageUrl}
			alt={fallbackLabel}
			onError={() => setErrored(true)}
			className="w-[132px] h-[132px] object-contain"
		/>
	);
}

export interface ProductDetailCardProps {
	detail: ProductDetailResponse;
	standalone?: boolean;
	onClose?: () => void;
	/** Optional externally controlled cart state (used by `ProductQuickModal` to stay synced with `/results`). */
	cartQuantity?: number;
	isUpdatingCart?: boolean;
	onIncrementCart?: () => void;
	onDecrementCart?: () => void;
}

/**
 * 2-column `.product-modal-panel` comparison card reused by both `/product/[id]`
 * and the card-origin `ProductQuickModal` on `/results`.
 */
export function ProductDetailCard({
	detail,
	standalone = false,
	onClose,
	cartQuantity: externalQty,
	isUpdatingCart: externalBusy,
	onIncrementCart: externalIncrement,
	onDecrementCart: externalDecrement,
}: ProductDetailCardProps) {
	const router = useRouter();
	const { data: session } = authClient.useSession();
	const isSignedIn = Boolean(session?.user);
	const isCartControlled =
		typeof externalIncrement === "function" && typeof externalDecrement === "function";

	const [internalQty, setInternalQty] = useState(0);
	const [internalBusy, setInternalBusy] = useState(false);

	const adapted = useMemo(() => productDetailToViewProps(detail), [detail]);
	const { product, comparisons, historyByTimeframe } = adapted;
	const displayTitle = cleanDisplayTitle(product.title);

	useEffect(() => {
		if (isCartControlled) return;
		if (!isSignedIn) {
			setInternalQty(0);
			return;
		}
		const loadCartQty = async () => {
			try {
				const res = await fetch("/api/v1/user/cart", { cache: "no-store" });
				if (!res.ok) return;
				const data = (await res.json()) as { items?: CartItemDto[] };
				const match = Array.isArray(data.items)
					? data.items.find((item) => item.productId === product.id)
					: undefined;
				setInternalQty(match?.quantity ?? 0);
			} catch {
				// Non-fatal.
			}
		};
		void loadCartQty();
		const onUpdated = () => void loadCartQty();
		window.addEventListener(CART_UPDATED_EVENT, onUpdated);
		return () => {
			window.removeEventListener(CART_UPDATED_EVENT, onUpdated);
		};
	}, [isCartControlled, isSignedIn, product.id]);

	const handleInternalDelta = async (delta: 1 | -1) => {
		if (!isSignedIn) {
			const target = `/product/${encodeURIComponent(product.asin_or_sku || String(product.id))}`;
			router.push(`/auth/sign-in?callbackUrl=${encodeURIComponent(target)}`);
			return;
		}
		const nextQty = Math.max(0, Math.min(MAX_CART_QUANTITY, internalQty + delta));
		if (nextQty === internalQty) return;

		setInternalBusy(true);
		try {
			const res =
				internalQty === 0 && nextQty > 0
					? await fetch("/api/v1/user/cart", {
							method: "POST",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({ productId: product.id, quantity: 1 }),
						})
					: nextQty === 0
						? await fetch(`/api/v1/user/cart/${product.id}`, { method: "DELETE" })
						: await fetch(`/api/v1/user/cart/${product.id}`, {
								method: "PATCH",
								headers: { "content-type": "application/json" },
								body: JSON.stringify({ quantity: nextQty }),
							});
			if (!res.ok) return;
			setInternalQty(nextQty);
			dispatchCartUpdated();
		} finally {
			setInternalBusy(false);
		}
	};

	const qty = isCartControlled ? (externalQty ?? 0) : internalQty;
	const isBusy = isCartControlled ? Boolean(externalBusy) : internalBusy;
	const onIncrement = isCartControlled ? externalIncrement : () => void handleInternalDelta(1);
	const onDecrement = isCartControlled ? externalDecrement : () => void handleInternalDelta(-1);

	const [timeframe, setTimeframe] = useState<TimeframeKey>("3M");
	const [selectedMarketplace, setSelectedMarketplace] = useState<string>(
		product.marketplaceLabel,
	);
	const [verdict, setVerdict] = useState<MiniVerdict | null>(null);

	useEffect(() => {
		setSelectedMarketplace(product.marketplaceLabel);
		setTimeframe("3M");
		setVerdict(null);
	}, [product.id, product.marketplaceLabel]);

	// Non-blocking verdict fetch; degrades silently on unsupported slugs or errors.
	useEffect(() => {
		const platform = resolveStorePlatform(product.marketplace);
		if (!platform || !product.asin_or_sku) return;

		let cancelled = false;
		void fetchProductVerdicts({
			platform,
			ids: [product.asin_or_sku],
		})
			.then((verdicts) => {
				if (cancelled) return;
				const match = verdicts[product.asin_or_sku];
				if (match) setVerdict(match);
			})
			.catch(() => {
				// Silent fallback when verdicts are unavailable.
			});

		return () => {
			cancelled = true;
		};
	}, [product.asin_or_sku, product.marketplace]);

	const sortedComparisons = useMemo(
		() =>
			[...comparisons].sort((a, b) => {
				if (a.in_stock !== b.in_stock) return a.in_stock ? -1 : 1;
				const aValid = hasValidPrice(a.current_price);
				const bValid = hasValidPrice(b.current_price);
				if (!aValid && !bValid) return 0;
				if (!aValid) return 1;
				if (!bValid) return -1;
				return a.current_price - b.current_price;
			}),
		[comparisons],
	);

	const timeframeSeries = historyByTimeframe[timeframe] ?? {};
	const activePoints = timeframeSeries[selectedMarketplace] ?? [];

	const inStockPrices = sortedComparisons
		.filter((c) => c.in_stock && hasValidPrice(c.current_price))
		.map((c) => c.current_price);
	const allPrices = inStockPrices.length
		? inStockPrices
		: sortedComparisons
				.filter((c) => hasValidPrice(c.current_price))
				.map((c) => c.current_price);
	const lowestPrice = allPrices.length ? formatINR(Math.min(...allPrices)) : "—";
	const highestPrice = allPrices.length ? formatINR(Math.max(...allPrices)) : "—";
	const inStockCount = sortedComparisons.filter((c) => c.in_stock).length;
	const storeCountLabel = inStockCount || sortedComparisons.length;
	const lastUpdated = formatUpdatedAt(product.updated_at);
	const verdictBadge = verdict ? verdictToBadgeProps(verdict) : null;
	const sharePath = `/product/${encodeURIComponent(product.asin_or_sku || String(product.id))}`;
	const subtitleParts = [product.brand, product.category, !product.in_stock ? "Out of stock" : null]
		.filter(Boolean)
		.join(" · ");

	return (
		<div
			className={`liquid-glass-strong product-modal-panel relative rounded-[28px] p-5 sm:p-6 ${
				standalone ? "product-standalone-panel w-full" : "origin-modal-panel"
			}`}
		>
			{onClose && (
				<button
					type="button"
					onClick={onClose}
					className="btn-light-pill absolute top-4 right-4 w-9 h-9 !p-0 text-[14px] z-10"
					aria-label="Close product details"
				>
					<X className="size-4" aria-hidden="true" />
				</button>
			)}

			{/* 2-Column Outer Split: Left Main Area (1fr) + Full-Height Compare Stores Column (310px) */}
			<div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-6 items-stretch">
				{/* Left Main Area */}
				<div className="flex flex-col gap-5 min-w-0">
					{/* Top Sub-Row: Compact Image + Verdict (160px) and Product Details (1fr) */}
					<div className="grid grid-cols-1 sm:grid-cols-[160px_minmax(0,1fr)] gap-5 items-start">
						<div className="flex flex-col items-center gap-2">
							<div className="w-full max-w-[160px] h-[160px] rounded-[20px] subtle-glass flex items-center justify-center overflow-hidden p-3">
								<ProductArtwork
									key={product.image_url ?? product.id}
									imageUrl={product.image_url}
									fallbackLabel={displayTitle}
								/>
							</div>

							{verdictBadge && (
								<span
									className={`inline-flex max-w-full items-center justify-center rounded-full border px-3 py-1 text-center text-[11px] font-semibold ${verdictBadge.badgeClass}`}
								>
									{verdictBadge.label}
								</span>
							)}
						</div>

						<div className="min-w-0 flex flex-col">
							<h2
								id="modal-product-title"
								className={`font-sans text-[20px] sm:text-[22px] font-bold ink-primary leading-snug line-clamp-2 ${
									onClose ? "pr-8 lg:pr-0" : ""
								}`}
							>
								{displayTitle}
							</h2>
							{subtitleParts && (
								<p
									id="modal-product-subtitle"
									className="text-[13px] ink-secondary font-normal mt-1"
								>
									{subtitleParts}
								</p>
							)}

							<div className="flex flex-wrap items-center gap-2 mt-3">
								<span className="inline-flex items-center subtle-glass rounded-full px-3.5 py-1 text-[12px] font-medium ink-primary">
									Available across {storeCountLabel}{" "}
									{storeCountLabel === 1 ? "store" : "stores"}
								</span>
							</div>

							<div className="grid grid-cols-2 items-center mt-4 pt-3.5 border-t hairline-border">
								<div>
									<div className="text-[12px] ink-secondary font-normal">Lowest price</div>
									<div
										id="modal-lowest-price"
										className="text-[25px] font-bold ink-primary leading-tight tracking-[-0.03em] mt-0.5"
									>
										{lowestPrice}
									</div>
								</div>
								<div className="pl-5 border-l hairline-border">
									<div className="text-[12px] ink-secondary font-normal">Highest price</div>
									<div
										id="modal-highest-price"
										className="text-[19px] font-semibold ink-secondary leading-tight mt-1"
									>
										{highestPrice}
									</div>
								</div>
							</div>
						</div>
					</div>

					{/* Bottom Sub-Row: Price History Chart spanning ONLY the Left Main Area */}
					<div className="min-w-0 border-t hairline-border pt-4">
						<PriceHistoryChart
							points={activePoints}
							storeLabel={selectedMarketplace}
							timeframe={timeframe}
							onTimeframeChange={setTimeframe}
							timeframes={TIMEFRAMES}
						/>
					</div>
				</div>

				{/* Right Column: Full-Height Compare Stores + Pinned Action Bar */}
				<div className="relative flex flex-col justify-between gap-4 lg:pl-6 min-w-0">
					<span
						aria-hidden="true"
						className="pointer-events-none hidden lg:block absolute left-0 top-2 bottom-2 w-px bg-gradient-to-b from-transparent via-[var(--border-hairline)] to-transparent"
					/>
					<div className="flex flex-col flex-1 min-h-0">
						<div
							className={`flex items-center justify-between gap-2 mb-2.5 ${
								onClose ? "pr-9" : ""
							}`}
						>
							<h3 className="text-[14px] font-semibold ink-primary">Compare Stores</h3>
							{lastUpdated && (
								<span className="text-[11px] ink-muted shrink-0">{lastUpdated}</span>
							)}
						</div>

						<div
							id="modal-stores-list"
							className="flex-1 max-h-[320px] overflow-y-auto pr-0.5 space-y-2"
						>
							{sortedComparisons.length > 0 ? (
								sortedComparisons.map((item) => {
									const isSelected = selectedMarketplace === item.marketplaceLabel;
									const outOfStock = !item.in_stock;
									const itemValid = hasValidPrice(item.current_price);
									const itemUrl = getSafeExternalUrl(item.product_url);
									return (
										<div
											key={item.id}
											onClick={() => setSelectedMarketplace(item.marketplaceLabel)}
											className={`cursor-pointer rounded-[18px] ${
												isSelected ? "active-glass-box" : "subtle-glass"
											} px-3.5 py-2 flex items-center justify-between gap-2 transition ${
												outOfStock ? "opacity-65" : ""
											}`}
										>
											<div className="min-w-0">
												<div className="text-[13px] font-semibold ink-primary truncate">
													{item.marketplaceLabel}
												</div>
												<div className="text-[11px] ink-muted truncate">
													{outOfStock
														? "Out of stock"
														: item.delivery_eta || "Available"}
												</div>
											</div>
											<div className="flex items-center gap-2 shrink-0">
												<span
													className={`text-[13.5px] font-bold ${
														outOfStock ? "ink-muted line-through" : "ink-primary"
													}`}
												>
													{itemValid ? formatINR(item.current_price) : "—"}
												</span>
												{itemUrl && (
													<a
														href={itemUrl}
														target="_blank"
														rel="noopener noreferrer"
														onClick={(e) => e.stopPropagation()}
														className={`btn-light-pill h-[26px] px-2.5 text-[11px] font-medium no-underline inline-flex items-center gap-1 ${
															outOfStock ? "opacity-50 pointer-events-none" : ""
														}`}
														title={
															outOfStock
																? "Out of stock"
																: `Open on ${item.marketplaceLabel}`
														}
													>
														<span>Visit</span>
														<ExternalLink className="size-3" aria-hidden="true" />
													</a>
												)}
											</div>
										</div>
									);
								})
							) : (
								<div className="subtle-glass rounded-[16px] p-3.5 text-[12px] leading-relaxed ink-secondary">
									No store listings recorded yet.
								</div>
							)}
						</div>
					</div>

					<div className="flex items-center gap-2 pt-1 shrink-0">
						<ShareMenu
							shareUrl={sharePath}
							title={`${displayTitle} — Daam`}
							text={`Track ${displayTitle} on ${product.marketplaceLabel} via Daam`}
							buttonId={standalone ? "product-share-button" : "modal-share-button"}
							menuPosition="above"
						/>

						<div id="modal-cart-action-area" className="flex-1 flex items-center gap-2 min-w-0">
							<QuantityStepper
								quantity={qty}
								size="lg"
								addButtonVariant="dark"
								disabled={isBusy}
								onIncrement={onIncrement}
								onDecrement={onDecrement}
							/>
							{qty > 0 && (
								<Link
									href="/cart"
									onClick={onClose}
									className="btn-light-pill h-[44px] px-3.5 text-[12px] font-semibold shrink-0 no-underline"
								>
									Cart →
								</Link>
							)}
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}

/**
 * Full standalone `/product/[id]` route view wrapping `ProductDetailCard` with an `Open Daam` pill CTA.
 */
export function ProductDetailView({ detail }: { detail: ProductDetailResponse }) {
	return (
		<main
			id="view-product"
			className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-3 px-5 pt-2 pb-4 sm:px-8"
		>
			<div className="flex items-center justify-end">
				<Link
					href="/search"
					className="btn-dark-pill h-[36px] px-4 text-[12.5px] font-medium no-underline inline-flex items-center gap-1.5"
				>
					<span>Open Daam</span>
					<ArrowRight className="size-3.5" aria-hidden="true" />
				</Link>
			</div>

			<ProductDetailCard detail={detail} standalone />
		</main>
	);
}
