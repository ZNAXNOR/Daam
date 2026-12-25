"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ProductDetailResponse, TimeframeKey } from "@daam/contracts";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { formatINR } from "@/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Separator } from "@/src/components/ui/separator";
import { PriceHistoryChart } from "./PriceHistoryChart";

const TIMEFRAMES: readonly TimeframeKey[] = ["1M", "3M", "6M", "1Y"];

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

function ProductThumbnail({
	imageUrl,
	fallbackLabel,
}: {
	imageUrl: string | null;
	fallbackLabel: string;
}) {
	const [errored, setErrored] = useState(false);

	if (!imageUrl || errored) {
		return (
			<div className="flex aspect-square w-full items-center justify-center rounded-2xl border border-hairline bg-surface-subtle text-2xl font-semibold tracking-wide text-ink-muted">
				{fallbackLabel.slice(0, 2).toUpperCase()}
			</div>
		);
	}

	return (
		<div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-hairline bg-surface p-4">
			<img
				src={imageUrl}
				alt=""
				onError={() => setErrored(true)}
				className="h-full w-full object-contain"
			/>
		</div>
	);
}

export function ProductDetailView({ detail }: { detail: ProductDetailResponse }) {
	const router = useRouter();
	const { product, comparisons, priceHistory, stats } = detail;

	const [timeframe, setTimeframe] = useState<TimeframeKey>("3M");
	const [selectedMarketplace, setSelectedMarketplace] = useState<string>(product.marketplace);

	const timeframeSeries = priceHistory.timeframes[timeframe] ?? {};
	const marketplacesWithHistory = useMemo(
		() =>
			Object.entries(timeframeSeries)
				.filter(([, pts]) => Array.isArray(pts) && pts.length > 0)
				.map(([market]) => market),
		[timeframeSeries],
	);

	const activeMarketplace = marketplacesWithHistory.includes(selectedMarketplace)
		? selectedMarketplace
		: marketplacesWithHistory.includes(product.marketplace)
			? product.marketplace
			: marketplacesWithHistory[0] ?? product.marketplace;

	const activePoints = timeframeSeries[activeMarketplace] ?? [];

	const handleBackToResults = () => {
		if (typeof window !== "undefined" && window.history.length > 1) {
			try {
				const ref = document.referrer;
				if (ref && new URL(ref).origin === window.location.origin) {
					router.back();
					return;
				}
			} catch {
				// Fall through to /results.
			}
		}
		router.push("/results");
	};

	const validPrice = hasValidPrice(product.current_price);
	const showMrp =
		validPrice &&
		typeof product.mrp === "number" &&
		Number.isFinite(product.mrp) &&
		product.mrp > product.current_price;
	const discountPct = showMrp
		? Math.round(((product.mrp! - product.current_price) / product.mrp!) * 100)
		: 0;
	const showDiscount = discountPct >= 1 && discountPct <= 99;
	const externalUrl = getSafeExternalUrl(product.product_url);
	const formattedDate = formatUpdatedAt(product.updated_at);

	const sortedComparisons = useMemo(
		() =>
			[...comparisons].sort((a, b) => {
				const aValid = hasValidPrice(a.current_price);
				const bValid = hasValidPrice(b.current_price);
				if (!aValid && !bValid) return 0;
				if (!aValid) return 1;
				if (!bValid) return -1;
				return a.current_price - b.current_price;
			}),
		[comparisons],
	);

	return (
		<main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8 sm:px-10 sm:py-10">
			{/* Top Navigation Breadcrumb */}
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-3">
					<Button type="button" variant="outline" size="sm" onClick={handleBackToResults}>
						<ArrowLeft />
						<span>Back to Results</span>
					</Button>
					<Link
						href="/search"
						className="text-sm font-medium text-ink-secondary underline-offset-4 hover:text-ink hover:underline"
					>
						Search
					</Link>
				</div>

				<span className="font-mono text-xs text-ink-muted">{product.asin_or_sku}</span>
			</div>

			{/* Product Overview */}
			<Card>
				<CardContent className="grid grid-cols-1 gap-6 p-6 md:grid-cols-[220px_minmax(0,1fr)] md:gap-8">
					<ProductThumbnail
						key={product.image_url ?? product.id}
						imageUrl={product.image_url}
						fallbackLabel={product.brand ?? product.marketplace}
					/>

					<div className="flex min-w-0 flex-col justify-between gap-4">
						<div>
							<div className="flex flex-wrap items-center gap-2">
								<Badge variant="secondary">{product.marketplace}</Badge>
								<Badge variant="outline">{product.category}</Badge>
								{!product.in_stock && (
									<Badge variant="outline" className="text-negative">
										Out of stock
									</Badge>
								)}
							</div>

							<h1 className="mt-3 font-display text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-3xl">
								{product.title}
							</h1>

							{product.brand && (
								<p className="mt-1.5 text-sm text-ink-secondary">
									Brand: <span className="font-medium text-ink">{product.brand}</span>
								</p>
							)}
						</div>

						<Separator />

						<div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
							<div>
								{validPrice ? (
									<div className="flex flex-wrap items-baseline gap-2.5">
										<span className="text-3xl font-bold tracking-tight text-ink">
											{formatINR(product.current_price)}
										</span>
										{showMrp && (
											<span className="text-base text-ink-muted line-through">
												{formatINR(product.mrp!)}
											</span>
										)}
										{showDiscount && (
											<Badge variant="secondary">{discountPct}% off</Badge>
										)}
									</div>
								) : (
									<span className="text-sm text-ink-muted">Price unavailable</span>
								)}

								<div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
									{product.delivery_eta && <span>ETA: {product.delivery_eta}</span>}
									{formattedDate && <span>Last seen {formattedDate}</span>}
								</div>
							</div>

							{externalUrl && (
								<Button asChild>
									<a href={externalUrl} target="_blank" rel="noopener noreferrer">
										<span>View on {product.marketplace}</span>
										<ExternalLink />
									</a>
								</Button>
							)}
						</div>
					</div>
				</CardContent>
			</Card>

			{/* Price Stats */}
			<section aria-label="Price summary" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
				<Card>
					<CardContent className="p-4">
						<p className="text-xs font-medium text-ink-muted">Current</p>
						<p className="mt-1 text-lg font-bold text-ink">
							{validPrice ? formatINR(product.current_price) : "—"}
						</p>
						<p className="mt-0.5 text-xs text-ink-secondary">{product.marketplace}</p>
					</CardContent>
				</Card>

				<Card>
					<CardContent className="p-4">
						<p className="text-xs font-medium text-ink-muted">Lowest</p>
						<p className="mt-1 text-lg font-bold text-ink">
							{hasValidPrice(stats.lowestPrice) ? formatINR(stats.lowestPrice) : "—"}
						</p>
						<p className="mt-0.5 text-xs text-ink-secondary">
							{stats.lowestMarketplace || "—"}
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardContent className="p-4">
						<p className="text-xs font-medium text-ink-muted">Average</p>
						<p className="mt-1 text-lg font-bold text-ink">
							{hasValidPrice(stats.averagePrice) ? formatINR(stats.averagePrice) : "—"}
						</p>
						<p className="mt-0.5 text-xs text-ink-secondary">
							Across {stats.storeCount} {stats.storeCount === 1 ? "store" : "stores"}
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardContent className="p-4">
						<p className="text-xs font-medium text-ink-muted">Highest</p>
						<p className="mt-1 text-lg font-bold text-ink">
							{hasValidPrice(stats.highestPrice) ? formatINR(stats.highestPrice) : "—"}
						</p>
						<p className="mt-0.5 text-xs text-ink-secondary">
							{stats.snapshotCount} {stats.snapshotCount === 1 ? "snapshot" : "snapshots"}
						</p>
					</CardContent>
				</Card>
			</section>

			{/* Price History Chart */}
			<Card>
				<CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<CardTitle className="text-base">Price History</CardTitle>
					</div>

					<div className="flex flex-wrap items-center gap-1.5">
						{TIMEFRAMES.map((tf) => {
							const isActive = tf === timeframe;
							return (
								<Button
									key={tf}
									type="button"
									size="sm"
									variant={isActive ? "default" : "outline"}
									aria-pressed={isActive}
									onClick={() => setTimeframe(tf)}
								>
									{tf}
								</Button>
							);
						})}
					</div>
				</CardHeader>

				<CardContent className="flex flex-col gap-4">
					{marketplacesWithHistory.length > 1 && (
						<div className="flex flex-wrap items-center gap-1.5">
							{marketplacesWithHistory.map((market) => {
								const isSelected = market === activeMarketplace;
								return (
									<Button
										key={market}
										type="button"
										size="sm"
										variant={isSelected ? "default" : "ghost"}
										onClick={() => setSelectedMarketplace(market)}
									>
										{market}
									</Button>
								);
							})}
						</div>
					)}

					<PriceHistoryChart points={activePoints} marketplace={activeMarketplace} />
				</CardContent>
			</Card>

			{/* Cross-Store Comparisons */}
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Store Listings</CardTitle>
				</CardHeader>
				<CardContent>
					{sortedComparisons.length <= 1 ? (
						<p className="text-sm text-ink-secondary">
							Currently tracked on <span className="font-medium text-ink">{product.marketplace}</span>.
							Additional store listings will appear here as they are observed.
						</p>
					) : (
						<ul className="divide-y divide-hairline">
							{sortedComparisons.map((item) => {
								const itemUrl = getSafeExternalUrl(item.product_url);
								const itemValid = hasValidPrice(item.current_price);
								const isLowest =
									itemValid &&
									hasValidPrice(stats.lowestPrice) &&
									item.current_price === stats.lowestPrice;

								return (
									<li
										key={item.id}
										className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
									>
										<div className="flex min-w-0 items-center gap-2.5">
											<Badge variant={isLowest ? "default" : "secondary"}>
												{item.marketplace}
											</Badge>
											{isLowest && (
												<span className="text-xs font-medium text-positive">
													Lowest price
												</span>
											)}
											{!item.in_stock && (
												<span className="text-xs text-negative">Out of stock</span>
											)}
											{item.delivery_eta && (
												<span className="text-xs text-ink-muted">
													· {item.delivery_eta}
												</span>
											)}
										</div>

										<div className="flex items-center gap-3">
											<span className="text-sm font-semibold text-ink">
												{itemValid ? formatINR(item.current_price) : "—"}
											</span>
											{itemUrl && (
												<Button asChild variant="outline" size="sm">
													<a href={itemUrl} target="_blank" rel="noopener noreferrer">
														<span>Visit</span>
														<ExternalLink />
													</a>
												</Button>
											)}
										</div>
									</li>
								);
							})}
						</ul>
					)}
				</CardContent>
			</Card>
		</main>
	);
}
