"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ProductRow } from "@daam/contracts";
import { searchCatalog, type ShoppingCategory } from "@/lib/api";
import { productRowToSearchSuggestion } from "@/lib/adapters/catalogAdapter";
import { HomeWaveBackdrop } from "@/components/HomeWaveBackdrop";
import { SearchBar } from "@/components/SearchBar";

const SEARCH_CATEGORIES: readonly ShoppingCategory[] = [
	"All Shopping",
	"E-commerce",
	"Quick Commerce",
	"Pharma",
	"Lab Tests",
];

const MAX_SUGGESTIONS = 6;
const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 280;

function buildResultsHref(query: string, category: ShoppingCategory): string {
	const qs = new URLSearchParams();
	qs.set("q", query);
	if (category !== "All Shopping") {
		qs.set("category", category);
	}
	return `/results?${qs.toString()}`;
}

export function SearchHomeView() {
	const router = useRouter();
	const containerRef = useRef<HTMLDivElement>(null);
	const requestIdRef = useRef(0);

	const [query, setQuery] = useState("");
	const [activeCategory, setActiveCategory] = useState<ShoppingCategory>("All Shopping");
	const [isCategoryOpen, setIsCategoryOpen] = useState(false);
	const [isSuggestionsOpen, setIsSuggestionsOpen] = useState(false);
	const [isFocused, setIsFocused] = useState(false);
	const [rows, setRows] = useState<ProductRow[]>([]);
	const [totalCount, setTotalCount] = useState(0);
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const trimmedQuery = query.trim();
	const isElevated = isFocused || isCategoryOpen || isSuggestionsOpen || trimmedQuery.length > 0;

	const runSearch = useCallback(async (q: string, category: ShoppingCategory) => {
		const requestId = ++requestIdRef.current;

		setIsLoading(true);
		setError(null);

		try {
			const data = await searchCatalog({
				q,
				category,
			});
			if (requestId !== requestIdRef.current) return;

			const list = Array.isArray(data.products) ? data.products : [];
			setRows(list.slice(0, MAX_SUGGESTIONS));
			setTotalCount(typeof data.count === "number" ? data.count : list.length);
			setIsSuggestionsOpen(true);
		} catch {
			if (requestId !== requestIdRef.current) return;
			setRows([]);
			setTotalCount(0);
			setError("Unable to search the live catalog right now.");
			setIsSuggestionsOpen(true);
		} finally {
			if (requestId === requestIdRef.current) {
				setIsLoading(false);
			}
		}
	}, []);

	// Debounced live autocomplete when query >= 2 chars.
	useEffect(() => {
		if (trimmedQuery.length < MIN_QUERY_LENGTH) {
			requestIdRef.current += 1;
			setRows([]);
			setTotalCount(0);
			setError(null);
			setIsLoading(false);
			setIsSuggestionsOpen(false);
			return;
		}

		setIsLoading(true);
		setError(null);
		setIsSuggestionsOpen(true);

		const timer = setTimeout(() => {
			void runSearch(trimmedQuery, activeCategory);
		}, DEBOUNCE_MS);

		return () => {
			clearTimeout(timer);
		};
	}, [activeCategory, runSearch, trimmedQuery]);

	useEffect(() => {
		return () => {
			requestIdRef.current += 1;
		};
	}, []);

	// Close dropdowns and return to rest on outside pointerdown, Tab-out focus loss, or Escape.
	useEffect(() => {
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target as Node | null;
			if (containerRef.current && target && containerRef.current.contains(target)) {
				return;
			}
			setIsFocused(false);
			setIsCategoryOpen(false);
			setIsSuggestionsOpen(false);
		};
		const onFocusIn = (event: FocusEvent) => {
			const target = event.target as Node | null;
			if (containerRef.current && target && containerRef.current.contains(target)) {
				return;
			}
			setIsFocused(false);
			setIsCategoryOpen(false);
			setIsSuggestionsOpen(false);
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setIsFocused(false);
				setIsCategoryOpen(false);
				setIsSuggestionsOpen(false);
				const inputEl = document.getElementById("hero-search-input");
				if (document.activeElement === inputEl && inputEl instanceof HTMLInputElement) {
					inputEl.blur();
				}
			}
		};
		document.addEventListener("pointerdown", onPointerDown);
		document.addEventListener("focusin", onFocusIn);
		window.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("pointerdown", onPointerDown);
			document.removeEventListener("focusin", onFocusIn);
			window.removeEventListener("keydown", onKeyDown);
		};
	}, []);

	const suggestions = useMemo(
		() => rows.map((row) => productRowToSearchSuggestion(row)),
		[rows],
	);

	return (
		<main
			id="view-home"
			className="view-section relative flex-1 min-h-0 h-full overflow-hidden flex flex-col items-center justify-center px-5 sm:px-6 pb-8 pt-2"
		>
			<HomeWaveBackdrop />

			<div
				className={`relative z-10 w-full max-w-[780px] text-center flex flex-col items-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
					isElevated ? "-translate-y-10 sm:-translate-y-14" : "translate-y-0"
				}`}
			>
				<div
					className={`origin-bottom transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
						isElevated ? "scale-[0.92] opacity-75 -mb-2" : "scale-100 opacity-100 mb-0"
					}`}
				>
					<h1 className="font-display text-[42px] sm:text-[56px] font-semibold tracking-[-0.025em] ink-primary leading-[1.06] mb-3.5">
						What are you <span className="ink-muted">looking for?</span>
					</h1>

					<p className="text-[16px] sm:text-[17px] ink-secondary font-normal mb-8">
						Search once. Compare across stores. Buy smarter.
					</p>
				</div>

				<SearchBar
					variant="hero"
					containerRef={containerRef}
					isExpanded={isElevated}
					onPointerDownContainer={() => setIsFocused(true)}
					query={query}
					onQueryChange={(val) => {
						setQuery(val);
						setIsCategoryOpen(false);
					}}
					onSubmit={(submittedQuery) => {
						setIsFocused(false);
						setIsCategoryOpen(false);
						setIsSuggestionsOpen(false);
						router.push(buildResultsHref(submittedQuery, activeCategory));
					}}
					categories={SEARCH_CATEGORIES}
					activeCategory={activeCategory}
					isCategoryOpen={isCategoryOpen}
					onToggleCategory={() => {
						setIsFocused(true);
						setIsCategoryOpen((prev) => !prev);
						setIsSuggestionsOpen(false);
					}}
					onSelectCategory={(cat) => {
						setActiveCategory(cat);
						setIsCategoryOpen(false);
					}}
					suggestions={suggestions}
					showSuggestions={isSuggestionsOpen}
					isLoading={isLoading}
					error={error}
					onRetry={() => void runSearch(trimmedQuery, activeCategory)}
					totalCount={totalCount}
					minQueryLength={MIN_QUERY_LENGTH}
					onSelectSuggestion={(product) => {
						setIsFocused(false);
						setIsCategoryOpen(false);
						setIsSuggestionsOpen(false);
						router.push(`/product/${encodeURIComponent(product.id)}`);
					}}
					onCloseDropdowns={() => {
						setIsFocused(false);
						setIsCategoryOpen(false);
						setIsSuggestionsOpen(false);
					}}
					onFocusInput={() => {
						setIsFocused(true);
						setIsCategoryOpen(false);
						if (trimmedQuery.length >= MIN_QUERY_LENGTH) {
							setIsSuggestionsOpen(true);
						}
					}}
				/>
			</div>
		</main>
	);
}
