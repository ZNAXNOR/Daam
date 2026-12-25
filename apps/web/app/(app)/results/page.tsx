"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { ProductRow } from "@daam/contracts";
import { AlertCircle, ArrowUpRight, Search, X } from "lucide-react";
import { searchCatalog } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Skeleton } from "@/src/components/ui/skeleton";

const CATEGORY_PILLS = [
	"All Shopping",
	"E-commerce",
	"Quick Commerce",
	"Pharma",
	"Lab Tests",
] as const;

type CategoryPill = (typeof CATEGORY_PILLS)[number];

const SORT_OPTIONS = [
	{ value: "relevance", label: "Relevance" },
	{ value: "price-asc", label: "Lowest price" },
	{ value: "price-desc", label: "Highest price" },
	{ value: "recent", label: "Recently updated" },
] as const;

type SortKey = (typeof SORT_OPTIONS)[number]["value"];

function isAbortError(error: unknown): boolean {
	return error instanceof DOMException && error.name === "AbortError";
}

function normalizeCategory(raw: string | null): CategoryPill {
	if (!raw) return "All Shopping";
	const found = CATEGORY_PILLS.find((c) => c.toLowerCase() === raw.trim().toLowerCase());
	return found ?? "All Shopping";
}

function normalizeSort(raw: string | null): SortKey {
	if (!raw) return "relevance";
	const found = SORT_OPTIONS.find((opt) => opt.value === raw);
	return found ? found.value : "relevance";
}

function buildResultsUrl(params: {
	q?: string;
	category?: CategoryPill;
	marketplace?: string;
	sort?: SortKey;
}): string {
	const qs = new URLSearchParams();
	if (params.q?.trim()) qs.set("q", params.q.trim());
	if (params.category && params.category !== "All Shopping") {
		qs.set("category", params.category);
	}
	if (params.marketplace?.trim()) {
		qs.set("marketplace", params.marketplace.trim());
	}
	if (params.sort && params.sort !== "relevance") {
		qs.set("sort", params.sort);
	}
	const str = qs.toString();
	return `/results${str ? `?${str}` : ""}`;
}

function hasValidPrice(price: number | null | undefined): price is number {
	return typeof price === "number" && Number.isFinite(price) && price > 0;
}

function parseTimestamp(iso: string | null | undefined): number {
	if (!iso) return 0;
	const ms = Date.parse(iso);
	return Number.isFinite(ms) ? ms : 0;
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
			<div className="flex aspect-[4/3] w-full items-center justify-center rounded-xl border border-hairline bg-surface-subtle text-lg font-semibold tracking-wide text-ink-muted">
				{fallbackLabel.slice(0, 2).toUpperCase()}
			</div>
		);
	}

	return (
		<div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-hairline bg-surface p-3">
			<img
				src={imageUrl}
				alt=""
				onError={() => setErrored(true)}
				className="h-full w-full object-contain"
			/>
		</div>
	);
}

function ResultsSkeleton() {
	return (
		<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{Array.from({ length: 6 }).map((_, idx) => (
				<Card key={idx} className="overflow-hidden">
					<CardContent className="flex flex-col gap-3 p-4">
						<Skeleton className="aspect-[4/3] w-full rounded-xl" />
						<div className="flex gap-2">
							<Skeleton className="h-5 w-20 rounded-full" />
							<Skeleton className="h-5 w-24 rounded-full" />
						</div>
						<Skeleton className="h-5 w-full" />
						<Skeleton className="h-4 w-2/3" />
						<Skeleton className="mt-1 h-6 w-28" />
					</CardContent>
				</Card>
			))}
		</div>
	);
}

function ResultsContent() {
	const router = useRouter();
	const searchParams = useSearchParams();

	const queryParam = searchParams.get("q") ?? "";
	const activeCategory = normalizeCategory(searchParams.get("category"));
	const activeMarketplace = searchParams.get("marketplace") ?? "";
	const activeSort = normalizeSort(searchParams.get("sort"));

	const [draftQuery, setDraftQuery] = useState(queryParam);
	const [rows, setRows] = useState<ProductRow[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		setDraftQuery(queryParam);
	}, [queryParam]);

	const fetchResults = useCallback(
		async (q: string, category: CategoryPill, signal?: AbortSignal) => {
			setIsLoading(true);
			setError(null);
			try {
				const data = await searchCatalog({ q, category, signal });
				if (signal?.aborted) return;
				setRows(Array.isArray(data.products) ? data.products : []);
			} catch (err) {
				if (isAbortError(err)) return;
				setRows([]);
				setError("Unable to load catalog results. Please try again.");
			} finally {
				if (!signal?.aborted) {
					setIsLoading(false);
				}
			}
		},
		[],
	);

	useEffect(() => {
		const controller = new AbortController();
		void fetchResults(queryParam, activeCategory, controller.signal);
		return () => controller.abort();
	}, [activeCategory, fetchResults, queryParam]);

	const availableMarketplaces = useMemo(() => {
		return [...new Set(rows.map((r) => r.marketplace).filter(Boolean))].sort((a, b) =>
			a.localeCompare(b),
		);
	}, [rows]);

	const visibleRows = useMemo(() => {
		const filtered = activeMarketplace
			? rows.filter((r) => r.marketplace === activeMarketplace)
			: rows;

		if (activeSort === "relevance") return filtered;

		return [...filtered].sort((a, b) => {
			if (activeSort === "price-asc" || activeSort === "price-desc") {
				const aValid = hasValidPrice(a.current_price);
				const bValid = hasValidPrice(b.current_price);
				if (!aValid && !bValid) return 0;
				if (!aValid) return 1;
				if (!bValid) return -1;
				return activeSort === "price-asc"
					? a.current_price - b.current_price
					: b.current_price - a.current_price;
			}
			// recent
			return parseTimestamp(b.updated_at) - parseTimestamp(a.updated_at);
		});
	}, [activeMarketplace, activeSort, rows]);

	const handleSearchSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		// Clear marketplace when q changes so stale store filters never zero out results.
		router.push(
			buildResultsUrl({
				q: draftQuery,
				category: activeCategory,
				sort: activeSort,
			}),
		);
	};

	const handleCategorySelect = (category: CategoryPill) => {
		// Clear marketplace when category changes.
		router.replace(
			buildResultsUrl({
				q: queryParam,
				category,
				sort: activeSort,
			}),
			{ scroll: false },
		);
	};

	const handleMarketplaceSelect = (marketplace: string) => {
		router.replace(
			buildResultsUrl({
				q: queryParam,
				category: activeCategory,
				marketplace: marketplace === activeMarketplace ? "" : marketplace,
				sort: activeSort,
			}),
			{ scroll: false },
		);
	};

	const handleSortSelect = (sort: SortKey) => {
		router.replace(
			buildResultsUrl({
				q: queryParam,
				category: activeCategory,
				marketplace: activeMarketplace,
				sort,
			}),
			{ scroll: false },
		);
	};

	const handleClearAll = () => {
		setDraftQuery("");
		router.push("/results");
	};

	const trimmedQ = queryParam.trim();
	const headingText = trimmedQ
		? `Results for "${trimmedQ}"`
		: "Recently tracked products";

	return (
		<main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 py-8 sm:px-10 sm:py-10">
			{/* Top Query & Category Controls */}
			<section className="flex flex-col gap-4 border-b border-hairline pb-6">
				<div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
					<div>
						<h1 className="font-display text-3xl font-semibold tracking-[-0.025em] text-ink sm:text-4xl">
							{headingText}
						</h1>
						<p className="mt-1 text-sm text-ink-secondary">
							{isLoading
								? "Querying live Neon catalog…"
								: `${visibleRows.length} ${
										visibleRows.length === 1 ? "product" : "products"
									} shown`}
						</p>
					</div>

					<form
						onSubmit={handleSearchSubmit}
						className="flex w-full items-center gap-2 md:max-w-md"
					>
						<div className="relative flex-1">
							<Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted" />
							<Input
								type="search"
								value={draftQuery}
								onChange={(e) => setDraftQuery(e.target.value)}
								placeholder="Refine search..."
								aria-label="Refine search query"
								className="pr-9 pl-10"
							/>
							{draftQuery.length > 0 && (
								<button
									type="button"
									onClick={() => setDraftQuery("")}
									aria-label="Clear search input"
									className="absolute top-1/2 right-2.5 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-subtle hover:text-ink cursor-pointer"
								>
									<X className="size-3.5" />
								</button>
							)}
						</div>
						<Button type="submit">Search</Button>
					</form>
				</div>

				{/* Category Filter Pills */}
				<div
					role="group"
					aria-label="Filter by shopping vertical"
					className="flex flex-wrap items-center gap-2"
				>
					{CATEGORY_PILLS.map((pill) => {
						const isActive = pill === activeCategory;
						return (
							<Button
								key={pill}
								type="button"
								size="sm"
								variant={isActive ? "default" : "outline"}
								aria-pressed={isActive}
								onClick={() => handleCategorySelect(pill)}
							>
								{pill}
							</Button>
						);
					})}
				</div>

				{/* Dynamic Marketplace & Sort Row */}
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div className="flex flex-wrap items-center gap-1.5">
						{availableMarketplaces.length > 0 && (
							<>
								<Button
									type="button"
									size="sm"
									variant={!activeMarketplace ? "default" : "outline"}
									onClick={() => handleMarketplaceSelect("")}
								>
									All Stores
								</Button>
								{availableMarketplaces.map((market) => {
									const isSelected = market === activeMarketplace;
									return (
										<Button
											key={market}
											type="button"
											size="sm"
											variant={isSelected ? "default" : "outline"}
											aria-pressed={isSelected}
											onClick={() => handleMarketplaceSelect(market)}
										>
											{market}
										</Button>
									);
								})}
							</>
						)}
					</div>

					<div className="flex flex-wrap items-center gap-1.5">
						<span className="mr-1 text-xs font-medium text-ink-muted">Sort:</span>
						{SORT_OPTIONS.map((opt) => {
							const isSelected = opt.value === activeSort;
							return (
								<Button
									key={opt.value}
									type="button"
									size="sm"
									variant={isSelected ? "default" : "ghost"}
									aria-pressed={isSelected}
									onClick={() => handleSortSelect(opt.value)}
								>
									{opt.label}
								</Button>
							);
						})}
					</div>
				</div>
			</section>

			{/* Results Body */}
			{isLoading ? (
				<ResultsSkeleton />
			) : error ? (
				<Card className="p-6">
					<div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
						<div className="flex items-center gap-2.5 text-sm text-negative">
							<AlertCircle className="size-4 shrink-0" />
							<span>{error}</span>
						</div>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => void fetchResults(queryParam, activeCategory)}
						>
							Retry
						</Button>
					</div>
				</Card>
			) : visibleRows.length === 0 ? (
				<Card className="p-10 text-center">
					<p className="text-base font-medium text-ink">
						{trimmedQ
							? `No tracked products matched "${trimmedQ}"`
							: "No tracked products found for this filter."}
					</p>
					<p className="mt-1.5 text-sm text-ink-secondary">
						Try clearing your filters or searching for another product.
					</p>
					<div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
						{(trimmedQ || activeCategory !== "All Shopping" || activeMarketplace) && (
							<Button type="button" variant="outline" onClick={handleClearAll}>
								Clear filters
							</Button>
						)}
						<Button asChild>
							<Link href="/search">Back to Search</Link>
						</Button>
					</div>
				</Card>
			) : (
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{visibleRows.map((row) => {
						const href = `/product/${encodeURIComponent(row.asin_or_sku || String(row.id))}`;
						const validPrice = hasValidPrice(row.current_price);
						const showMrp =
							validPrice &&
							typeof row.mrp === "number" &&
							Number.isFinite(row.mrp) &&
							row.mrp > row.current_price;
						const discountPct = showMrp
							? Math.round(((row.mrp! - row.current_price) / row.mrp!) * 100)
							: 0;
						const showDiscount = discountPct >= 1 && discountPct <= 99;

						return (
							<Link key={row.id} href={href} className="group block no-underline">
								<Card className="flex h-full flex-col overflow-hidden transition group-hover:-translate-y-0.5 group-hover:border-hairline-strong">
									<CardContent className="flex flex-1 flex-col gap-3 p-4">
										<ProductThumbnail
											key={row.image_url ?? row.id}
											imageUrl={row.image_url}
											fallbackLabel={row.brand ?? row.marketplace}
										/>

										<div className="flex flex-wrap items-center gap-1.5">
											<Badge variant="secondary">{row.marketplace}</Badge>
											<Badge variant="outline">{row.category}</Badge>
											{!row.in_stock && (
												<Badge variant="outline" className="text-negative">
													Out of stock
												</Badge>
											)}
										</div>

										<div className="min-w-0 flex-1">
											<h2 className="line-clamp-2 text-sm font-semibold leading-snug text-ink group-hover:underline">
												{row.title}
											</h2>
											{row.brand && (
												<p className="mt-1 truncate text-xs text-ink-secondary">
													{row.brand}
												</p>
											)}
										</div>

										<div className="mt-auto flex items-end justify-between gap-2 border-t border-hairline pt-3">
											<div>
												{validPrice ? (
													<div className="flex flex-wrap items-baseline gap-2">
														<span className="text-lg font-bold tracking-tight text-ink">
															{formatINR(row.current_price)}
														</span>
														{showMrp && (
															<span className="text-xs text-ink-muted line-through">
																{formatINR(row.mrp!)}
															</span>
														)}
														{showDiscount && (
															<Badge variant="secondary" className="text-[11px]">
																{discountPct}% off
															</Badge>
														)}
													</div>
												) : (
													<span className="text-xs text-ink-muted">
														Price unavailable
													</span>
												)}
												{row.delivery_eta && (
													<p className="mt-0.5 text-xs text-ink-muted">
														{row.delivery_eta}
													</p>
												)}
											</div>

											<ArrowUpRight className="size-4 shrink-0 text-ink-muted transition group-hover:text-ink" />
										</div>
									</CardContent>
								</Card>
							</Link>
						);
					})}
				</div>
			)}
		</main>
	);
}

export default function ResultsPage() {
	return (
		<Suspense
			fallback={
				<main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 py-8 sm:px-10 sm:py-10">
					<Skeleton className="h-10 w-72" />
					<ResultsSkeleton />
				</main>
			}
		>
			<ResultsContent />
		</Suspense>
	);
}
