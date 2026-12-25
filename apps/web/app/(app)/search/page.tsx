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

export default function SearchPage() {
	const router = useRouter();
	const containerRef = useRef<HTMLDivElement>(null);
	const requestIdRef = useRef(0);

	const [query, setQuery] = useState("");
	const [activeCategory, setActiveCategory] = useState<ShoppingCategory>("All Shopping");
	const [isCategoryOpen, setIsCategoryOpen] = useState(false);
	const [isSuggestionsOpen, setIsSuggestionsOpen] = useState(false);
	const [rows, setRows] = useState<ProductRow[]>([]);
	const [totalCount, setTotalCount] = useState(0);
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const trimmedQuery = query.trim();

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

	// Close both dropdowns on outside pointerdown or Escape.
	useEffect(() => {
		const onPointerDown = (event: PointerEvent) => {
			const target = event.target as Node | null;
			if (containerRef.current && target && containerRef.current.contains(target)) {
				return;
			}
			setIsCategoryOpen(false);
			setIsSuggestionsOpen(false);
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setIsCategoryOpen(false);
				setIsSuggestionsOpen(false);
			}
		};
		document.addEventListener("pointerdown", onPointerDown);
		window.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("pointerdown", onPointerDown);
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
			className="view-section relative flex-1 flex flex-col items-center justify-center px-5 sm:px-6 pb-20 pt-10"
		>
			<HomeWaveBackdrop />

			<div className="relative z-10 w-full max-w-[740px] text-center flex flex-col items-center">
				<h1 className="font-display text-[42px] sm:text-[56px] font-semibold tracking-[-0.025em] ink-primary leading-[1.06] mb-4">
					What are you <span className="ink-muted">looking for?</span>
				</h1>

				<p className="text-[16px] sm:text-[17px] ink-secondary font-normal mb-9">
					Search once. Compare across stores. Buy smarter.
				</p>

				<SearchBar
					variant="hero"
					containerRef={containerRef}
					query={query}
					onQueryChange={(val) => {
						setQuery(val);
						setIsCategoryOpen(false);
					}}
					onSubmit={(submittedQuery) => {
						setIsCategoryOpen(false);
						setIsSuggestionsOpen(false);
						router.push(buildResultsHref(submittedQuery, activeCategory));
					}}
					categories={SEARCH_CATEGORIES}
					activeCategory={activeCategory}
					isCategoryOpen={isCategoryOpen}
					onToggleCategory={() => {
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
						setIsCategoryOpen(false);
						setIsSuggestionsOpen(false);
						router.push(`/product/${encodeURIComponent(product.id)}`);
					}}
					onCloseDropdowns={() => {
						setIsCategoryOpen(false);
						setIsSuggestionsOpen(false);
					}}
					onFocusInput={() => {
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
