"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ProductRow } from "@daam/contracts";
import { AlertCircle, ArrowRight, Loader2, Search, X } from "lucide-react";
import { searchCatalog } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";

const CATEGORY_PILLS = [
	"All Shopping",
	"E-commerce",
	"Quick Commerce",
	"Pharma",
	"Lab Tests",
] as const;

type CategoryPill = (typeof CATEGORY_PILLS)[number];

const MAX_SUGGESTIONS = 6;
const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 280;

function isAbortError(error: unknown): boolean {
	return error instanceof DOMException && error.name === "AbortError";
}

function buildResultsHref(query: string, category: CategoryPill): string {
	const qs = new URLSearchParams();
	qs.set("q", query);
	if (category !== "All Shopping") {
		qs.set("category", category);
	}
	return `/results?${qs.toString()}`;
}

function buildProductHref(row: ProductRow): string {
	return `/product/${encodeURIComponent(row.asin_or_sku || String(row.id))}`;
}

export default function SearchPage() {
	const router = useRouter();
	const containerRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const abortRef = useRef<AbortController | null>(null);

	const [query, setQuery] = useState("");
	const [activeCategory, setActiveCategory] = useState<CategoryPill>("All Shopping");
	const [suggestions, setSuggestions] = useState<ProductRow[]>([]);
	const [totalCount, setTotalCount] = useState(0);
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [validationMsg, setValidationMsg] = useState<string | null>(null);
	const [isDropdownOpen, setIsDropdownOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(-1);
	const [failedImages, setFailedImages] = useState<Record<number, true>>({});

	const trimmedQuery = query.trim();

	const runSearch = useCallback(async (q: string, category: CategoryPill) => {
		abortRef.current?.abort();
		const controller = new AbortController();
		abortRef.current = controller;

		setIsLoading(true);
		setError(null);

		try {
			const data = await searchCatalog({
				q,
				category,
				signal: controller.signal,
			});
			if (controller.signal.aborted) return;

			const rows = Array.isArray(data.products) ? data.products : [];
			setSuggestions(rows.slice(0, MAX_SUGGESTIONS));
			setTotalCount(typeof data.count === "number" ? data.count : rows.length);
			setActiveIndex(-1);
			setIsDropdownOpen(true);
		} catch (err) {
			if (isAbortError(err)) return;
			setSuggestions([]);
			setTotalCount(0);
			setError("Unable to search the live catalog right now.");
			setIsDropdownOpen(true);
		} finally {
			if (!controller.signal.aborted) {
				setIsLoading(false);
			}
		}
	}, []);

	// Debounced live autocomplete when query >= 2 chars.
	useEffect(() => {
		if (trimmedQuery.length < MIN_QUERY_LENGTH) {
			abortRef.current?.abort();
			setSuggestions([]);
			setTotalCount(0);
			setError(null);
			setIsLoading(false);
			setIsDropdownOpen(false);
			setActiveIndex(-1);
			return;
		}

		setIsLoading(true);
		setError(null);
		setIsDropdownOpen(true);

		const timer = setTimeout(() => {
			void runSearch(trimmedQuery, activeCategory);
		}, DEBOUNCE_MS);

		return () => {
			clearTimeout(timer);
		};
	}, [activeCategory, runSearch, trimmedQuery]);

	// Cleanup any in-flight request on unmount.
	useEffect(() => {
		return () => {
			abortRef.current?.abort();
		};
	}, []);

	// Close dropdown on outside click.
	useEffect(() => {
		const handlePointerDown = (event: MouseEvent) => {
			if (!containerRef.current?.contains(event.target as Node)) {
				setIsDropdownOpen(false);
				setActiveIndex(-1);
			}
		};
		document.addEventListener("mousedown", handlePointerDown);
		return () => document.removeEventListener("mousedown", handlePointerDown);
	}, []);

	const handleSubmit = (event: React.FormEvent) => {
		event.preventDefault();
		if (!trimmedQuery) {
			setValidationMsg("Enter a product name, brand, or ASIN to search.");
			inputRef.current?.focus();
			return;
		}

		if (isDropdownOpen && activeIndex >= 0 && suggestions[activeIndex]) {
			setIsDropdownOpen(false);
			router.push(buildProductHref(suggestions[activeIndex]));
			return;
		}

		setValidationMsg(null);
		setIsDropdownOpen(false);
		router.push(buildResultsHref(trimmedQuery, activeCategory));
	};

	const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "Escape") {
			setIsDropdownOpen(false);
			setActiveIndex(-1);
			return;
		}

		if (!isDropdownOpen || suggestions.length === 0) return;

		if (event.key === "ArrowDown") {
			event.preventDefault();
			setActiveIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			setActiveIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
		}
	};

	const handleClear = () => {
		setQuery("");
		setValidationMsg(null);
		setSuggestions([]);
		setTotalCount(0);
		setError(null);
		setIsDropdownOpen(false);
		setActiveIndex(-1);
		inputRef.current?.focus();
	};

	const showDropdown = isDropdownOpen && trimmedQuery.length >= MIN_QUERY_LENGTH;

	return (
		<main className="flex flex-1 flex-col items-center justify-center px-6 py-16 sm:px-10 sm:py-24">
			<div className="w-full max-w-2xl">
				<div className="text-center">
					<h1 className="font-display text-4xl font-semibold tracking-[-0.025em] text-ink sm:text-5xl">
						Search tracked prices
					</h1>
					<p className="mt-3 text-base text-ink-secondary sm:text-lg">
						Look up live crowdsourced prices across stores before you buy.
					</p>
				</div>

				{/* Category Filter Pills */}
				<div
					role="group"
					aria-label="Filter by shopping vertical"
					className="mt-8 flex flex-wrap items-center justify-center gap-2"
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
								onClick={() => setActiveCategory(pill)}
							>
								{pill}
							</Button>
						);
					})}
				</div>

				{/* Search Form & Live Autocomplete Dropdown */}
				<div ref={containerRef} className="relative mt-6">
					<form onSubmit={handleSubmit} className="flex items-center gap-2">
						<div className="relative flex-1">
							<Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-muted" />
							<Input
								ref={inputRef}
								type="search"
								value={query}
								onChange={(e) => {
									setQuery(e.target.value);
									if (validationMsg) setValidationMsg(null);
								}}
								onFocus={() => {
									if (trimmedQuery.length >= MIN_QUERY_LENGTH) {
										setIsDropdownOpen(true);
									}
								}}
								onKeyDown={handleKeyDown}
								placeholder="Search product, brand, or ASIN..."
								aria-label="Search tracked products"
								aria-expanded={showDropdown}
								aria-autocomplete="list"
								className="h-12 pr-10 pl-11 text-base shadow-pill-light"
							/>
							{query.length > 0 && (
								<button
									type="button"
									onClick={handleClear}
									aria-label="Clear search query"
									className="absolute top-1/2 right-3 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-subtle hover:text-ink cursor-pointer"
								>
									<X className="size-4" />
								</button>
							)}
						</div>

						<Button type="submit" size="lg" className="h-12 px-6">
							Search
						</Button>
					</form>

					{validationMsg && (
						<p role="alert" className="mt-2.5 text-center text-sm text-negative">
							{validationMsg}
						</p>
					)}

					{showDropdown && (
						<div
							role="listbox"
							aria-label="Live catalog suggestions"
							className="absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl border border-hairline-strong bg-surface shadow-modal"
						>
							{isLoading ? (
								<div className="flex flex-col gap-2 p-3">
									<div className="flex items-center gap-2 px-2 py-1 text-xs font-medium text-ink-secondary">
										<Loader2 className="size-3.5 animate-spin" />
										<span>Searching live catalog…</span>
									</div>
									{[0, 1, 2].map((idx) => (
										<div
											key={idx}
											className="daam-shimmer h-12 w-full rounded-xl"
										/>
									))}
								</div>
							) : error ? (
								<div className="flex items-center justify-between gap-3 p-4">
									<div className="flex items-center gap-2.5 text-sm text-negative">
										<AlertCircle className="size-4 shrink-0" />
										<span>{error}</span>
									</div>
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => void runSearch(trimmedQuery, activeCategory)}
									>
										Retry
									</Button>
								</div>
							) : suggestions.length === 0 ? (
								<div className="px-5 py-6 text-center">
									<p className="text-sm font-medium text-ink">
										No tracked products matched &ldquo;{trimmedQuery}&rdquo;
									</p>
									<p className="mt-1 text-xs text-ink-secondary">
										Try a different keyword or switch the vertical filter above.
									</p>
								</div>
							) : (
								<>
									<ul className="divide-y divide-hairline">
										{suggestions.map((row, idx) => {
											const isHighlighted = idx === activeIndex;
											const hasValidPrice =
												typeof row.current_price === "number" &&
												Number.isFinite(row.current_price) &&
												row.current_price > 0;
											const hasHigherMrp =
												hasValidPrice &&
												typeof row.mrp === "number" &&
												Number.isFinite(row.mrp) &&
												row.mrp > row.current_price;
											const showImage =
												Boolean(row.image_url) && !failedImages[row.id];

											return (
												<li key={row.id} role="option" aria-selected={isHighlighted}>
													<Link
														href={buildProductHref(row)}
														onClick={() => setIsDropdownOpen(false)}
														className={`flex items-center justify-between gap-4 px-4 py-3 transition ${
															isHighlighted
																? "bg-surface-subtle"
																: "hover:bg-surface-subtle"
														}`}
													>
														<div className="flex min-w-0 items-center gap-3">
															{showImage ? (
																<img
																	src={row.image_url as string}
																	alt=""
																	onError={() =>
																		setFailedImages((prev) => ({
																			...prev,
																			[row.id]: true,
																		}))
																	}
																	className="size-10 shrink-0 rounded-lg border border-hairline bg-surface object-contain p-1"
																/>
															) : (
																<div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-hairline bg-surface-subtle text-xs font-semibold text-ink-muted">
																	{(row.brand ?? row.marketplace).slice(0, 2).toUpperCase()}
																</div>
															)}

															<div className="min-w-0">
																<p className="truncate text-sm font-medium text-ink">
																	{row.title}
																</p>
																<div className="mt-1 flex flex-wrap items-center gap-1.5">
																	<Badge variant="secondary">
																		{row.marketplace}
																	</Badge>
																	{row.brand && (
																		<span className="truncate text-xs text-ink-secondary">
																			{row.brand}
																		</span>
																	)}
																	{row.delivery_eta && (
																		<span className="text-xs text-ink-muted">
																			· {row.delivery_eta}
																		</span>
																	)}
																</div>
															</div>
														</div>

														<div className="shrink-0 text-right">
															{hasValidPrice ? (
																<div className="text-sm font-semibold text-ink">
																	{formatINR(row.current_price)}
																</div>
															) : (
																<div className="text-xs text-ink-muted">
																	Price unavailable
																</div>
															)}
															{hasHigherMrp && (
																<div className="text-xs text-ink-muted line-through">
																	{formatINR(row.mrp as number)}
																</div>
															)}
														</div>
													</Link>
												</li>
											);
										})}
									</ul>

									{totalCount > MAX_SUGGESTIONS && (
										<div className="border-t border-hairline bg-surface-subtle/60 px-4 py-2.5">
											<Link
												href={buildResultsHref(trimmedQuery, activeCategory)}
												onClick={() => setIsDropdownOpen(false)}
												className="flex items-center justify-between text-xs font-medium text-ink hover:underline"
											>
												<span>View all {totalCount} results</span>
												<ArrowRight className="size-3.5" />
											</Link>
										</div>
									)}
								</>
							)}
						</div>
					)}
				</div>
			</div>
		</main>
	);
}
