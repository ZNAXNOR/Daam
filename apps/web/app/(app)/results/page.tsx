"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { MiniVerdict, ProductRow, StorePlatform } from "@daam/contracts";
import { AlertCircle } from "lucide-react";
import { fetchProductVerdicts, searchCatalog, type ShoppingCategory } from "@/lib/api";
import {
	formatMarketplaceName,
	productRowToCardProps,
	verdictToBadgeProps,
} from "@/lib/adapters/catalogAdapter";
import { authClient } from "@/src/lib/auth/client";
import {
	CART_UPDATED_EVENT,
	dispatchCartUpdated,
	type CartItemDto,
} from "@/src/lib/cart";
import { ProductCard } from "@/components/ProductCard";
import { SearchBar } from "@/components/SearchBar";
import { Button } from "@/src/components/ui/button";
import { Card } from "@/src/components/ui/card";
import { Skeleton } from "@/src/components/ui/skeleton";

const CATEGORY_PILLS: readonly ShoppingCategory[] = [
	"All Shopping",
	"E-commerce",
	"Quick Commerce",
	"Pharma",
	"Lab Tests",
];

const SORT_OPTIONS = [
	{ value: "relevance", label: "Relevance" },
	{ value: "price-asc", label: "Lowest price" },
	{ value: "price-desc", label: "Highest price" },
	{ value: "recent", label: "Recently updated" },
] as const;

type SortKey = (typeof SORT_OPTIONS)[number]["value"];

const DISPLAY_TO_PLATFORM: Record<string, StorePlatform> = {
	amazon: "amazon_in",
	"amazon us": "amazon_com",
	flipkart: "flipkart",
	blinkit: "blinkit",
	zepto: "zepto",
	"swiggy instamart": "instamart",
	instamart: "instamart",
	bigbasket: "bigbasket",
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

function resolvePlatformSlug(marketplace: string): StorePlatform | null {
	const key = marketplace.trim().toLowerCase();
	if (DISPLAY_TO_PLATFORM[key]) return DISPLAY_TO_PLATFORM[key];
	if (Object.values(DISPLAY_TO_PLATFORM).includes(key as StorePlatform)) {
		return key as StorePlatform;
	}
	return null;
}

function normalizeCategory(raw: string | null): ShoppingCategory {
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
	category?: ShoppingCategory;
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

function ResultsSkeleton() {
	return (
		<div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
			{Array.from({ length: 8 }).map((_, idx) => (
				<div key={idx} className="liquid-glass rounded-[24px] p-4 flex flex-col gap-3">
					<Skeleton className="h-[176px] w-full rounded-[18px]" />
					<Skeleton className="h-5 w-full" />
					<Skeleton className="h-4 w-2/3" />
					<Skeleton className="mt-1 h-6 w-28" />
				</div>
			))}
		</div>
	);
}

function ResultsContent() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const searchZoneRef = useRef<HTMLDivElement>(null);
	const requestIdRef = useRef(0);
	const { data: session } = authClient.useSession();
	const isSignedIn = Boolean(session?.user);

	const [savedProductIds, setSavedProductIds] = useState<Set<number>>(new Set());
	const [savingProductIds, setSavingProductIds] = useState<Set<number>>(new Set());

	const queryParam = searchParams.get("q") ?? "";
	const activeCategory = normalizeCategory(searchParams.get("category"));
	const activeMarketplace = searchParams.get("marketplace") ?? "";
	const activeSort = normalizeSort(searchParams.get("sort"));

	const [draftQuery, setDraftQuery] = useState(queryParam);
	const [isCategoryOpen, setIsCategoryOpen] = useState(false);
	const [rows, setRows] = useState<ProductRow[]>([]);
	const [verdictsByRowId, setVerdictsByRowId] = useState<Record<number, MiniVerdict>>({});
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		setDraftQuery(queryParam);
	}, [queryParam]);

	useEffect(() => {
		if (!isSignedIn) {
			setSavedProductIds(new Set());
			return;
		}
		const loadSavedCartIds = async () => {
			try {
				const res = await fetch("/api/v1/user/cart", { cache: "no-store" });
				if (!res.ok) return;
				const data = (await res.json()) as { items?: CartItemDto[] };
				const ids = new Set<number>(
					Array.isArray(data.items) ? data.items.map((item) => item.productId) : [],
				);
				setSavedProductIds(ids);
			} catch {
				// Non-fatal.
			}
		};
		void loadSavedCartIds();
		const onCartUpdated = () => void loadSavedCartIds();
		window.addEventListener(CART_UPDATED_EVENT, onCartUpdated);
		return () => {
			window.removeEventListener(CART_UPDATED_EVENT, onCartUpdated);
		};
	}, [isSignedIn]);

	const handleToggleSave = async (productId: number) => {
		if (!isSignedIn) {
			const qs = searchParams.toString();
			const callback = `/results${qs ? `?${qs}` : ""}`;
			router.push(`/auth/sign-in?callbackUrl=${encodeURIComponent(callback)}`);
			return;
		}
		const isCurrentlySaved = savedProductIds.has(productId);
		setSavingProductIds((prev) => new Set(prev).add(productId));
		try {
			const res = isCurrentlySaved
				? await fetch(`/api/v1/user/cart/${productId}`, { method: "DELETE" })
				: await fetch("/api/v1/user/cart", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ productId, quantity: 1 }),
					});
			if (!res.ok) return;
			setSavedProductIds((prev) => {
				const next = new Set(prev);
				if (isCurrentlySaved) next.delete(productId);
				else next.add(productId);
				return next;
			});
			dispatchCartUpdated();
		} finally {
			setSavingProductIds((prev) => {
				const next = new Set(prev);
				next.delete(productId);
				return next;
			});
		}
	};

	useEffect(() => {
		if (!isCategoryOpen) return;
		const onPointerDown = (event: PointerEvent) => {
			if (searchZoneRef.current && !searchZoneRef.current.contains(event.target as Node)) {
				setIsCategoryOpen(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setIsCategoryOpen(false);
		};
		document.addEventListener("pointerdown", onPointerDown);
		window.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("pointerdown", onPointerDown);
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [isCategoryOpen]);

	const fetchResults = useCallback(
		async (q: string, category: ShoppingCategory) => {
			const requestId = ++requestIdRef.current;
			setIsLoading(true);
			setError(null);
			setVerdictsByRowId({});

			try {
				const data = await searchCatalog({ q, category });
				if (requestId !== requestIdRef.current) return;

				const products = Array.isArray(data.products) ? data.products : [];
				setRows(products);
				setIsLoading(false);

				// Non-blocking follow-up fetch for MiniVerdicts; failures degrade silently.
				const grouped = new Map<StorePlatform, ProductRow[]>();
				for (const row of products) {
					const platform = resolvePlatformSlug(row.marketplace);
					if (!platform || !row.asin_or_sku) continue;
					const list = grouped.get(platform) ?? [];
					list.push(row);
					grouped.set(platform, list);
				}

				if (grouped.size > 0) {
					void Promise.allSettled(
						[...grouped.entries()].map(async ([platform, groupRows]) => {
							const ids = groupRows.map((r) => r.asin_or_sku).slice(0, 20);
							const verdicts = await fetchProductVerdicts({ platform, ids });
							if (requestId !== requestIdRef.current) return;
							setVerdictsByRowId((prev) => {
								const next = { ...prev };
								for (const row of groupRows) {
									const verdict = verdicts[row.asin_or_sku];
									if (verdict) next[row.id] = verdict;
								}
								return next;
							});
						}),
					);
				}
			} catch {
				if (requestId !== requestIdRef.current) return;
				setRows([]);
				setError("Unable to load catalog results. Please try again.");
				setIsLoading(false);
			}
		},
		[],
	);

	useEffect(() => {
		void fetchResults(queryParam, activeCategory);
		return () => {
			requestIdRef.current += 1;
		};
	}, [activeCategory, fetchResults, queryParam]);

	const availableMarketplaces = useMemo(() => {
		return [...new Set(rows.map((r) => r.marketplace).filter(Boolean))].sort((a, b) =>
			formatMarketplaceName(a).localeCompare(formatMarketplaceName(b)),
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
			return parseTimestamp(b.updated_at) - parseTimestamp(a.updated_at);
		});
	}, [activeMarketplace, activeSort, rows]);

	const handleSearchSubmit = (submittedQuery: string) => {
		setIsCategoryOpen(false);
		router.push(
			buildResultsUrl({
				q: submittedQuery,
				category: activeCategory,
				sort: activeSort,
			}),
		);
	};

	const handleClearSearch = () => {
		setDraftQuery("");
		setIsCategoryOpen(false);
		router.push(
			buildResultsUrl({
				category: activeCategory,
				sort: activeSort,
			}),
		);
	};

	const handleCategorySelect = (category: ShoppingCategory) => {
		setIsCategoryOpen(false);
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
		setIsCategoryOpen(false);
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

					<div ref={searchZoneRef} className="w-full md:w-auto md:min-w-[380px]">
						<SearchBar
							variant="compact"
							query={draftQuery}
							onQueryChange={setDraftQuery}
							onSubmit={handleSearchSubmit}
							onClear={handleClearSearch}
							categories={CATEGORY_PILLS}
							activeCategory={activeCategory}
							isCategoryOpen={isCategoryOpen}
							onToggleCategory={() => setIsCategoryOpen((prev) => !prev)}
							onSelectCategory={handleCategorySelect}
							placeholder="Refine search..."
						/>
					</div>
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
											{formatMarketplaceName(market)}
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
				<div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
					{visibleRows.map((row) => {
						const cardProps = productRowToCardProps(row);
						const rawVerdict = verdictsByRowId[row.id];
						const verdict = rawVerdict ? verdictToBadgeProps(rawVerdict) : null;
						const href = `/product/${encodeURIComponent(row.asin_or_sku || String(row.id))}`;

						return (
							<ProductCard
								key={row.id}
								{...cardProps}
								verdict={verdict}
								savedInCart={savedProductIds.has(row.id)}
								isSavingCart={savingProductIds.has(row.id)}
								onToggleSave={() => void handleToggleSave(row.id)}
								onOpen={() => router.push(href)}
							/>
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
