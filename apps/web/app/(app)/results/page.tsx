"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { MiniVerdict, ProductRow, StorePlatform } from "@daam/contracts";
import { AlertCircle } from "lucide-react";
import { fetchProductVerdicts, searchCatalog, type ShoppingCategory } from "@/lib/api";
import {
	productRowToCardProps,
	verdictToBadgeProps,
} from "@/lib/adapters/catalogAdapter";
import { authClient } from "@/src/lib/auth/client";
import {
	CART_UPDATED_EVENT,
	dispatchCartUpdated,
	MAX_CART_QUANTITY,
	type CartItemDto,
} from "@/src/lib/cart";
import { ProductCard } from "@/components/ProductCard";
import { FilterSidebar, type FilterFacet } from "@/components/results/FilterSidebar";
import { ProductQuickModal } from "@/components/results/ProductQuickModal";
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

const VERDICT_BATCH_SIZE = 20;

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
		<div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
			{Array.from({ length: 6 }).map((_, idx) => (
				<div key={idx} className="liquid-glass rounded-[24px] p-4 flex flex-col gap-3">
					<Skeleton className="h-[176px] w-full rounded-[18px]" />
					<Skeleton className="h-5 w-full" />
					<Skeleton className="h-4 w-2/3" />
					<Skeleton className="mt-1 h-[38px] w-full rounded-full" />
				</div>
			))}
		</div>
	);
}

interface QuickModalState {
	isOpen: boolean;
	asinOrId: string | null;
	productId: number | null;
	triggerEl: HTMLElement | null;
}

function ResultsContent() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const requestIdRef = useRef(0);
	const { data: session } = authClient.useSession();
	const isSignedIn = Boolean(session?.user);

	const queryParam = searchParams.get("q") ?? "";
	const activeCategory = normalizeCategory(searchParams.get("category"));
	const urlMarketplace = searchParams.get("marketplace") ?? "";
	const activeSort = normalizeSort(searchParams.get("sort"));

	const [rows, setRows] = useState<ProductRow[]>([]);
	const [verdictsByRowId, setVerdictsByRowId] = useState<Record<number, MiniVerdict>>({});
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	// Client-side faceted filters populated dynamically from live catalog rows.
	const [selectedBrands, setSelectedBrands] = useState<Set<string>>(new Set());
	const [selectedStores, setSelectedStores] = useState<Set<string>>(() =>
		urlMarketplace ? new Set([urlMarketplace]) : new Set(),
	);
	const [minPrice, setMinPrice] = useState("");
	const [maxPrice, setMaxPrice] = useState("");
	const [inStockOnly, setInStockOnly] = useState(false);

	// Live Universal Cart state keyed by DB productId.
	const [cartQuantities, setCartQuantities] = useState<Record<number, number>>({});
	const [updatingCartIds, setUpdatingCartIds] = useState<Set<number>>(new Set());

	// Origin-aware quick-view modal state.
	const [quickModal, setQuickModal] = useState<QuickModalState>({
		isOpen: false,
		asinOrId: null,
		productId: null,
		triggerEl: null,
	});

	useEffect(() => {
		setSelectedStores(urlMarketplace ? new Set([urlMarketplace]) : new Set());
	}, [urlMarketplace]);

	// Load live cart quantities whenever signed in or cart mutates elsewhere.
	useEffect(() => {
		if (!isSignedIn) {
			setCartQuantities({});
			return;
		}
		const loadCartQuantities = async () => {
			try {
				const res = await fetch("/api/v1/user/cart", { cache: "no-store" });
				if (!res.ok) return;
				const data = (await res.json()) as { items?: CartItemDto[] };
				const map: Record<number, number> = {};
				if (Array.isArray(data.items)) {
					for (const item of data.items) {
						map[item.productId] = item.quantity;
					}
				}
				setCartQuantities(map);
			} catch {
				// Non-fatal.
			}
		};
		void loadCartQuantities();
		const onCartUpdated = () => void loadCartQuantities();
		window.addEventListener(CART_UPDATED_EVENT, onCartUpdated);
		return () => {
			window.removeEventListener(CART_UPDATED_EVENT, onCartUpdated);
		};
	}, [isSignedIn]);

	const handleUpdateCartQuantity = useCallback(
		async (productId: number, delta: 1 | -1) => {
			if (!isSignedIn) {
				const qs = searchParams.toString();
				const callback = `/results${qs ? `?${qs}` : ""}`;
				router.push(`/auth/sign-in?callbackUrl=${encodeURIComponent(callback)}`);
				return;
			}
			const currentQty = cartQuantities[productId] ?? 0;
			const nextQty = Math.max(0, Math.min(MAX_CART_QUANTITY, currentQty + delta));
			if (nextQty === currentQty) return;

			setUpdatingCartIds((prev) => new Set(prev).add(productId));
			try {
				const res =
					currentQty === 0 && nextQty > 0
						? await fetch("/api/v1/user/cart", {
								method: "POST",
								headers: { "content-type": "application/json" },
								body: JSON.stringify({ productId, quantity: 1 }),
							})
						: nextQty === 0
							? await fetch(`/api/v1/user/cart/${productId}`, { method: "DELETE" })
							: await fetch(`/api/v1/user/cart/${productId}`, {
									method: "PATCH",
									headers: { "content-type": "application/json" },
									body: JSON.stringify({ quantity: nextQty }),
								});
				if (!res.ok) return;
				setCartQuantities((prev) => {
					const next = { ...prev };
					if (nextQty === 0) delete next[productId];
					else next[productId] = nextQty;
					return next;
				});
				dispatchCartUpdated();
			} finally {
				setUpdatingCartIds((prev) => {
					const next = new Set(prev);
					next.delete(productId);
					return next;
				});
			}
		},
		[cartQuantities, isSignedIn, router, searchParams],
	);

	const fetchResults = useCallback(async (q: string, category: ShoppingCategory) => {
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

			// Group rows by StorePlatform and chunk into batches of 20 so all up-to-60 results load verdicts.
			const grouped = new Map<StorePlatform, ProductRow[]>();
			for (const row of products) {
				const platform = resolvePlatformSlug(row.marketplace);
				if (!platform || !row.asin_or_sku) continue;
				const list = grouped.get(platform) ?? [];
				list.push(row);
				grouped.set(platform, list);
			}

			if (grouped.size > 0) {
				const tasks: Array<Promise<void>> = [];
				for (const [platform, groupRows] of grouped.entries()) {
					for (let i = 0; i < groupRows.length; i += VERDICT_BATCH_SIZE) {
						const chunk = groupRows.slice(i, i + VERDICT_BATCH_SIZE);
						const ids = chunk.map((r) => r.asin_or_sku);
						tasks.push(
							fetchProductVerdicts({ platform, ids }).then((verdicts) => {
								if (requestId !== requestIdRef.current) return;
								setVerdictsByRowId((prev) => {
									const next = { ...prev };
									for (const row of chunk) {
										const verdict = verdicts[row.asin_or_sku];
										if (verdict) next[row.id] = verdict;
									}
									return next;
								});
							}),
						);
					}
				}
				void Promise.allSettled(tasks);
			}
		} catch {
			if (requestId !== requestIdRef.current) return;
			setRows([]);
			setError("Unable to load catalog results. Please try again.");
			setIsLoading(false);
		}
	}, []);

	useEffect(() => {
		void fetchResults(queryParam, activeCategory);
		return () => {
			requestIdRef.current += 1;
		};
	}, [activeCategory, fetchResults, queryParam]);

	// Dynamic Brand and Store facets derived from live catalog rows.
	const brandFacets = useMemo<FilterFacet[]>(() => {
		const counts = new Map<string, number>();
		for (const row of rows) {
			const brand = row.brand?.trim();
			if (!brand) continue;
			counts.set(brand, (counts.get(brand) ?? 0) + 1);
		}
		return [...counts.entries()]
			.sort((a, b) => a[0].localeCompare(b[0]))
			.map(([value, count]) => ({ value, count }));
	}, [rows]);

	const storeFacets = useMemo<FilterFacet[]>(() => {
		const counts = new Map<string, number>();
		for (const row of rows) {
			if (!row.marketplace) continue;
			counts.set(row.marketplace, (counts.get(row.marketplace) ?? 0) + 1);
		}
		return [...counts.entries()]
			.sort((a, b) => a[0].localeCompare(b[0]))
			.map(([value, count]) => ({ value, count }));
	}, [rows]);

	const visibleRows = useMemo(() => {
		const minNum = minPrice.trim() !== "" ? Number(minPrice) : null;
		const maxNum = maxPrice.trim() !== "" ? Number(maxPrice) : null;

		const filtered = rows.filter((row) => {
			if (inStockOnly && !row.in_stock) return false;
			if (selectedStores.size > 0 && !selectedStores.has(row.marketplace)) return false;
			if (selectedBrands.size > 0) {
				const brand = row.brand?.trim() ?? "";
				if (!brand || !selectedBrands.has(brand)) return false;
			}
			if (minNum !== null && Number.isFinite(minNum)) {
				if (!hasValidPrice(row.current_price) || row.current_price < minNum) return false;
			}
			if (maxNum !== null && Number.isFinite(maxNum)) {
				if (!hasValidPrice(row.current_price) || row.current_price > maxNum) return false;
			}
			return true;
		});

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
	}, [activeSort, inStockOnly, maxPrice, minPrice, rows, selectedBrands, selectedStores]);

	const activeFilterCount =
		selectedBrands.size +
		selectedStores.size +
		(minPrice.trim() !== "" ? 1 : 0) +
		(maxPrice.trim() !== "" ? 1 : 0) +
		(inStockOnly ? 1 : 0);

	const handleToggleBrand = (brand: string, checked: boolean) => {
		setSelectedBrands((prev) => {
			const next = new Set(prev);
			if (checked) next.add(brand);
			else next.delete(brand);
			return next;
		});
	};

	const handleToggleStore = (store: string, checked: boolean) => {
		setSelectedStores((prev) => {
			const next = new Set(prev);
			if (checked) next.add(store);
			else next.delete(store);
			return next;
		});
	};

	const handleResetFilters = () => {
		setSelectedBrands(new Set());
		setSelectedStores(new Set());
		setMinPrice("");
		setMaxPrice("");
		setInStockOnly(false);
		if (urlMarketplace) {
			router.replace(
				buildResultsUrl({
					q: queryParam,
					category: activeCategory,
					sort: activeSort,
				}),
				{ scroll: false },
			);
		}
	};

	const handleSortSelect = (sort: SortKey) => {
		router.replace(
			buildResultsUrl({
				q: queryParam,
				category: activeCategory,
				marketplace: urlMarketplace,
				sort,
			}),
			{ scroll: false },
		);
	};

	const handleClearAll = () => {
		handleResetFilters();
		router.push("/results");
	};

	const trimmedQ = queryParam.trim();
	const headingText = trimmedQ
		? `Results for "${trimmedQ}"`
		: "Recently tracked products";

	return (
		<main className="mx-auto flex w-full max-w-[1380px] flex-1 flex-col gap-6 px-5 py-4 sm:px-8 sm:py-6">
			{/* Top Layout: Left Filter Sidebar + Right Toolbar & Grid */}
			<div className="flex flex-col lg:flex-row items-start gap-7">
				<FilterSidebar
					brandFacets={brandFacets}
					selectedBrands={selectedBrands}
					onToggleBrand={handleToggleBrand}
					storeFacets={storeFacets}
					selectedStores={selectedStores}
					onToggleStore={handleToggleStore}
					minPrice={minPrice}
					maxPrice={maxPrice}
					onPriceRangeChange={(lo, hi) => {
						setMinPrice(lo);
						setMaxPrice(hi);
					}}
					inStockOnly={inStockOnly}
					onToggleInStock={() => setInStockOnly((prev) => !prev)}
					activeFilterCount={activeFilterCount}
					onResetFilters={handleResetFilters}
				/>

				<section className="flex-1 min-w-0 w-full flex flex-col gap-5">
					{/* Results Toolbar */}
					<div className="flex flex-col gap-3.5 border-b border-hairline pb-4">
						<div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
							<div>
								<h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-ink">
									{headingText}
								</h1>
								<p className="mt-1 text-sm text-ink-secondary">
									{isLoading
										? "Searching across stores..."
										: `${visibleRows.length} ${
												visibleRows.length === 1 ? "product" : "products"
											} · ${activeCategory}`}
								</p>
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
					</div>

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
								Try adjusting or clearing your filters to see more results.
							</p>
							<div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
								{(trimmedQ || activeCategory !== "All Shopping" || activeFilterCount > 0) && (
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
						<div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
							{visibleRows.map((row) => {
								const cardProps = productRowToCardProps(row);
								const rawVerdict = verdictsByRowId[row.id];
								const verdict = rawVerdict ? verdictToBadgeProps(rawVerdict) : null;
								const asinOrId = row.asin_or_sku || String(row.id);

								return (
									<ProductCard
										key={row.id}
										{...cardProps}
										verdict={verdict}
										cartQuantity={cartQuantities[row.id] ?? 0}
										isUpdatingCart={updatingCartIds.has(row.id)}
										onIncrementCart={() => void handleUpdateCartQuantity(row.id, 1)}
										onDecrementCart={() => void handleUpdateCartQuantity(row.id, -1)}
										onOpen={(triggerEl) =>
											setQuickModal({
												isOpen: true,
												asinOrId,
												productId: row.id,
												triggerEl,
											})
										}
									/>
								);
							})}
						</div>
					)}
				</section>
			</div>

			{/* Origin-Aware Quick-View Modal */}
			<ProductQuickModal
				isOpen={quickModal.isOpen}
				asinOrId={quickModal.asinOrId}
				productId={quickModal.productId}
				triggerEl={quickModal.triggerEl}
				onClose={() => setQuickModal((prev) => ({ ...prev, isOpen: false }))}
				cartQuantity={quickModal.productId ? (cartQuantities[quickModal.productId] ?? 0) : 0}
				isUpdatingCart={
					quickModal.productId ? updatingCartIds.has(quickModal.productId) : false
				}
				onIncrementCart={() => {
					if (quickModal.productId) {
						void handleUpdateCartQuantity(quickModal.productId, 1);
					}
				}}
				onDecrementCart={() => {
					if (quickModal.productId) {
						void handleUpdateCartQuantity(quickModal.productId, -1);
					}
				}}
			/>
		</main>
	);
}

export default function ResultsPage() {
	return (
		<Suspense
			fallback={
				<main className="mx-auto flex w-full max-w-[1380px] flex-1 flex-col gap-6 px-5 py-4 sm:px-8 sm:py-6">
					<Skeleton className="h-10 w-72" />
					<ResultsSkeleton />
				</main>
			}
		>
			<ResultsContent />
		</Suspense>
	);
}
