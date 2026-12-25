"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
	ArrowLeft,
	ExternalLink,
	Minus,
	Plus,
	ShoppingBag,
	Trash2,
} from "lucide-react";
import { formatINR } from "@/lib/format";
import {
	CART_UPDATED_EVENT,
	dispatchCartUpdated,
	MAX_CART_QUANTITY,
	type CartItemDto,
} from "@/src/lib/cart";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Skeleton } from "@/src/components/ui/skeleton";

function CartItemThumb({
	imageUrl,
	title,
}: {
	imageUrl: string | null;
	title: string;
}) {
	const [errored, setErrored] = useState(false);

	if (imageUrl && !errored) {
		return (
			<img
				src={imageUrl}
				alt={title}
				onError={() => setErrored(true)}
				className="size-16 rounded-2xl object-contain bg-white/80 dark:bg-white/10 p-1.5 shrink-0 ring-1 ring-hairline"
			/>
		);
	}

	return (
		<div className="flex size-16 shrink-0 items-center justify-center rounded-2xl border border-hairline bg-surface-subtle text-sm font-semibold text-ink-muted">
			{title.slice(0, 2).toUpperCase()}
		</div>
	);
}

function getSafeExternalUrl(raw: string | null | undefined): string | null {
	if (!raw) return null;
	try {
		const url = new URL(raw);
		if (url.protocol === "http:" || url.protocol === "https:") {
			return url.toString();
		}
		return null;
	} catch {
		return null;
	}
}

export function CartView() {
	const [items, setItems] = useState<CartItemDto[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [busyProductId, setBusyProductId] = useState<number | null>(null);
	const [confirmClear, setConfirmClear] = useState(false);
	const [clearing, setClearing] = useState(false);

	const loadCart = useCallback(async () => {
		setLoading(true);
		setError(null);
		try {
			const res = await fetch("/api/v1/user/cart", { cache: "no-store" });
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { error?: string };
				setError(body.error || "Could not load your Universal Cart.");
				return;
			}
			const data = (await res.json()) as { items?: CartItemDto[] };
			setItems(Array.isArray(data.items) ? data.items : []);
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Could not load your Universal Cart.",
			);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void loadCart();
		const onUpdated = () => void loadCart();
		window.addEventListener(CART_UPDATED_EVENT, onUpdated);
		return () => {
			window.removeEventListener(CART_UPDATED_EVENT, onUpdated);
		};
	}, [loadCart]);

	const handleQuantityChange = async (item: CartItemDto, nextQty: number) => {
		if (nextQty < 1 || nextQty > MAX_CART_QUANTITY) return;
		setBusyProductId(item.productId);
		setError(null);
		try {
			const res = await fetch(`/api/v1/user/cart/${item.productId}`, {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ quantity: nextQty }),
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { error?: string };
				setError(body.error || "Could not update quantity.");
				return;
			}
			setItems((prev) =>
				prev.map((entry) =>
					entry.productId === item.productId
						? { ...entry, quantity: nextQty }
						: entry,
				),
			);
			dispatchCartUpdated();
		} finally {
			setBusyProductId(null);
		}
	};

	const handleRemoveItem = async (productId: number) => {
		setBusyProductId(productId);
		setError(null);
		try {
			const res = await fetch(`/api/v1/user/cart/${productId}`, {
				method: "DELETE",
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { error?: string };
				setError(body.error || "Could not remove item.");
				return;
			}
			setItems((prev) => prev.filter((entry) => entry.productId !== productId));
			dispatchCartUpdated();
		} finally {
			setBusyProductId(null);
		}
	};

	const handleClearCart = async () => {
		setClearing(true);
		setError(null);
		try {
			const res = await fetch("/api/v1/user/cart", { method: "DELETE" });
			if (!res.ok) {
				setError("Could not clear your cart.");
				return;
			}
			setItems([]);
			setConfirmClear(false);
			dispatchCartUpdated();
		} finally {
			setClearing(false);
		}
	};

	const groupedStores = useMemo(() => {
		const map = new Map<
			string,
			{
				marketplaceLabel: string;
				items: CartItemDto[];
				unitCount: number;
				subtotal: number;
			}
		>();

		for (const item of items) {
			const key = item.marketplaceLabel;
			const existing = map.get(key) ?? {
				marketplaceLabel: key,
				items: [],
				unitCount: 0,
				subtotal: 0,
			};
			existing.items.push(item);
			existing.unitCount += item.quantity;
			if (typeof item.livePrice === "number" && item.livePrice > 0) {
				existing.subtotal += item.livePrice * item.quantity;
			}
			map.set(key, existing);
		}

		return Array.from(map.values());
	}, [items]);

	const totalUnits = useMemo(
		() => items.reduce((sum, item) => sum + item.quantity, 0),
		[items],
	);

	const combinedSubtotal = useMemo(
		() => groupedStores.reduce((sum, group) => sum + group.subtotal, 0),
		[groupedStores],
	);

	return (
		<main className="mx-auto w-full max-w-[1380px] flex-1 px-5 sm:px-8 pt-2 pb-16">
			<div className="mb-5 flex flex-wrap items-center justify-between gap-4">
				<Link
					href="/"
					className="btn-light-pill h-[38px] px-4 text-[13px] font-medium no-underline"
				>
					<ArrowLeft className="size-4" aria-hidden="true" />
					<span>Back to Search</span>
				</Link>

				{items.length > 0 && (
					<div className="flex items-center gap-2">
						{confirmClear ? (
							<>
								<Button
									type="button"
									size="sm"
									variant="outline"
									onClick={() => setConfirmClear(false)}
									disabled={clearing}
								>
									Cancel
								</Button>
								<Button
									type="button"
									size="sm"
									onClick={() => void handleClearCart()}
									disabled={clearing}
								>
									{clearing ? "Clearing…" : "Confirm clear?"}
								</Button>
							</>
						) : (
							<button
								type="button"
								onClick={() => setConfirmClear(true)}
								className="text-[13px] font-medium ink-secondary hover:text-negative underline cursor-pointer"
							>
								Clear cart
							</button>
						)}
					</div>
				)}
			</div>

			<section className="liquid-glass rounded-[28px] p-6 sm:p-7">
				<div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b hairline-border">
					<div className="flex items-start gap-3.5">
						<div className="size-11 rounded-full btn-dark-pill flex items-center justify-center shrink-0 pointer-events-none">
							<ShoppingBag className="size-5" aria-hidden="true" />
						</div>
						<div>
							<h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] ink-primary leading-tight">
								Your Universal Cart
							</h1>
							<p className="text-[13.5px] ink-secondary font-normal mt-0.5">
								Track saved products across stores with live prices and store subtotals.
							</p>
						</div>
					</div>

					<span className="btn-light-pill px-4 py-2 text-[13px] font-semibold pointer-events-none">
						{totalUnits} {totalUnits === 1 ? "item" : "items"} in cart
					</span>
				</div>

				{error && (
					<div
						role="alert"
						className="mt-5 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative"
					>
						{error}
					</div>
				)}

				{loading ? (
					<div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
						<div className="lg:col-span-8 space-y-4">
							<Skeleton className="h-36 w-full rounded-[22px]" />
							<Skeleton className="h-36 w-full rounded-[22px]" />
						</div>
						<div className="lg:col-span-4">
							<Skeleton className="h-52 w-full rounded-[22px]" />
						</div>
					</div>
				) : items.length === 0 ? (
					<div className="py-12 text-center">
						<div className="size-12 rounded-full subtle-glass mx-auto mb-4 flex items-center justify-center ink-secondary">
							<ShoppingBag className="size-5" aria-hidden="true" />
						</div>
						<h2 className="font-display text-2xl font-semibold ink-primary">
							Your Universal Cart is empty
						</h2>
						<p className="mt-1.5 text-sm ink-secondary max-w-md mx-auto">
							Save products from search results or product pages to monitor live prices
							and compare store totals.
						</p>
						<div className="mt-6">
							<Link href="/" className="btn-dark-pill h-11 px-6 text-sm no-underline">
								Search Catalog
							</Link>
						</div>
					</div>
				) : (
					<div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
						{/* Left 8 Columns: Store-Grouped Items */}
						<div className="lg:col-span-8 space-y-5">
							{groupedStores.map((group) => (
								<div
									key={group.marketplaceLabel}
									className="subtle-glass rounded-[22px] p-4 sm:p-5 space-y-4"
								>
									<div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b hairline-border">
										<div className="flex items-center gap-2">
											<h2 className="text-base font-bold ink-primary">
												{group.marketplaceLabel}
											</h2>
											<Badge variant="secondary">
												{group.unitCount} {group.unitCount === 1 ? "unit" : "units"}
											</Badge>
										</div>
										<div className="text-sm font-bold ink-primary">
											Subtotal: {group.subtotal > 0 ? formatINR(group.subtotal) : "—"}
										</div>
									</div>

									<div className="space-y-3">
										{group.items.map((item) => {
											const isBusy = busyProductId === item.productId;
											const detailHref = `/product/${encodeURIComponent(item.asinOrSku || String(item.productId))}`;
											const storeUrl = getSafeExternalUrl(item.productUrl);

											return (
												<div
													key={item.id}
													className="liquid-glass rounded-[20px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
												>
													<div className="flex items-start gap-3.5 min-w-0">
														<CartItemThumb
															imageUrl={item.imageUrl}
															title={item.title}
														/>
														<div className="min-w-0">
															<Link
																href={detailHref}
																className="text-sm font-semibold ink-primary hover:underline line-clamp-2 no-underline"
															>
																{item.title}
															</Link>
															<div className="mt-1.5 flex flex-wrap items-center gap-2">
																<span className="text-base font-bold ink-primary">
																	{item.livePrice !== null
																		? formatINR(item.livePrice)
																		: "Price unavailable"}
																</span>
																{item.priceDelta !== null && item.priceDelta < 0 && (
																	<Badge
																		variant="outline"
																		className="border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15"
																	>
																		Dropped {formatINR(Math.abs(item.priceDelta))}
																	</Badge>
																)}
																{item.priceDelta !== null && item.priceDelta > 0 && (
																	<Badge
																		variant="outline"
																		className="border-negative/30 bg-negative/12 text-negative dark:border-negative/35 dark:bg-negative/15"
																	>
																		Up {formatINR(item.priceDelta)}
																	</Badge>
																)}
																{!item.inStock && (
																	<Badge variant="outline" className="text-negative">
																		Out of stock
																	</Badge>
																)}
															</div>
														</div>
													</div>

													<div className="flex flex-wrap items-center gap-2 shrink-0">
														<div className="inline-flex items-center rounded-full border border-hairline bg-surface-subtle p-1">
															<button
																type="button"
																onClick={() =>
																	void handleQuantityChange(item, item.quantity - 1)
																}
																disabled={isBusy || item.quantity <= 1}
																aria-label="Decrease quantity"
																className="size-7 rounded-full flex items-center justify-center ink-primary hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
															>
																<Minus className="size-3.5" aria-hidden="true" />
															</button>
															<span className="px-2.5 text-xs font-semibold ink-primary">
																{item.quantity}
															</span>
															<button
																type="button"
																onClick={() =>
																	void handleQuantityChange(item, item.quantity + 1)
																}
																disabled={isBusy || item.quantity >= MAX_CART_QUANTITY}
																aria-label="Increase quantity"
																className="size-7 rounded-full flex items-center justify-center ink-primary hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
															>
																<Plus className="size-3.5" aria-hidden="true" />
															</button>
														</div>

														{storeUrl && (
															<Button asChild size="sm" variant="outline">
																<a
																	href={storeUrl}
																	target="_blank"
																	rel="noopener noreferrer"
																>
																	<span>Open on {item.marketplaceLabel}</span>
																	<ExternalLink className="size-3.5" aria-hidden="true" />
																</a>
															</Button>
														)}

														<Button
															type="button"
															size="sm"
															variant="ghost"
															onClick={() => void handleRemoveItem(item.productId)}
															disabled={isBusy}
															aria-label={`Remove ${item.title} from cart`}
															className="text-negative hover:text-negative"
														>
															<Trash2 className="size-4" aria-hidden="true" />
														</Button>
													</div>
												</div>
											);
										})}
									</div>
								</div>
							))}
						</div>

						{/* Right 4 Columns: Combined Summary Sidebar */}
						<aside className="lg:col-span-4 subtle-glass rounded-[22px] p-5 space-y-4">
							<h2 className="text-base font-bold ink-primary pb-3 border-b hairline-border">
								Basket Summary
							</h2>

							<div className="space-y-2 text-sm">
								{groupedStores.map((group) => (
									<div
										key={group.marketplaceLabel}
										className="flex items-center justify-between gap-2"
									>
										<span className="ink-secondary">
											{group.marketplaceLabel} ({group.unitCount})
										</span>
										<span className="font-semibold ink-primary">
											{group.subtotal > 0 ? formatINR(group.subtotal) : "—"}
										</span>
									</div>
								))}
							</div>

							<div className="pt-3 border-t hairline-border flex items-baseline justify-between gap-2">
								<span className="text-sm font-semibold ink-primary">
									Combined Estimate
								</span>
								<span className="text-xl font-bold ink-primary">
									{combinedSubtotal > 0 ? formatINR(combinedSubtotal) : "—"}
								</span>
							</div>

							<p className="text-xs ink-muted leading-relaxed">
								Final shipping fees and checkout discounts are confirmed directly on
								each retailer&apos;s site.
							</p>

							<Link
								href="/"
								className="btn-dark-pill w-full h-[42px] text-[13px] no-underline"
							>
								Continue searching
							</Link>
						</aside>
					</div>
				)}
			</section>
		</main>
	);
}
