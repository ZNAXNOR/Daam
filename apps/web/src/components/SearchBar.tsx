"use client";

import React, { useEffect, useRef, useState } from "react";
import type { Product, ShoppingCategory } from "@/lib/api";
import { cleanDisplayTitle, formatINR } from "@/lib/format";
import { triggerEmptyShake } from "@/lib/ui";
import { CategoryDropdown, CategoryDropdownMenu } from "./CategoryDropdown";

export interface SearchBarProps {
	variant: "hero" | "compact";
	query: string;
	onQueryChange: (value: string) => void;
	onSubmit: (query: string) => void;
	onClear?: () => void;
	categories: readonly ShoppingCategory[];
	activeCategory: ShoppingCategory;
	isCategoryOpen: boolean;
	onToggleCategory: () => void;
	onSelectCategory: (category: ShoppingCategory) => void;
	suggestions?: readonly Product[];
	showSuggestions?: boolean;
	isLoading?: boolean;
	error?: string | null;
	onRetry?: () => void;
	totalCount?: number;
	minQueryLength?: number;
	onSelectSuggestion?: (product: Product) => void;
	onCloseDropdowns?: () => void;
	onFocusInput?: () => void;
	onPointerDownContainer?: () => void;
	containerRef?: React.RefObject<HTMLDivElement | null>;
	isExpanded?: boolean;
	placeholder?: string;
}

export function SearchBar({
	variant,
	query,
	onQueryChange,
	onSubmit,
	onClear,
	categories,
	activeCategory,
	isCategoryOpen,
	onToggleCategory,
	onSelectCategory,
	suggestions = [],
	showSuggestions = false,
	isLoading = false,
	error = null,
	onRetry,
	totalCount,
	minQueryLength = 1,
	onSelectSuggestion,
	onCloseDropdowns,
	onFocusInput,
	onPointerDownContainer,
	containerRef,
	isExpanded = false,
	placeholder,
}: SearchBarProps) {
	const formRef = useRef<HTMLFormElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const [activeIndex, setActiveIndex] = useState(-1);
	const trimmedQuery = query.trim();

	useEffect(() => {
		setActiveIndex(-1);
	}, [suggestions, showSuggestions, trimmedQuery]);

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (!trimmedQuery) {
			triggerEmptyShake(formRef.current, inputRef.current);
			return;
		}

		if (
			showSuggestions &&
			activeIndex >= 0 &&
			suggestions[activeIndex] &&
			onSelectSuggestion
		) {
			onSelectSuggestion(suggestions[activeIndex]);
			return;
		}

		onSubmit(trimmedQuery);
	};

	const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Escape") {
			setActiveIndex(-1);
			onCloseDropdowns?.();
			return;
		}

		if (!showSuggestions || suggestions.length === 0) return;

		if (e.key === "ArrowDown") {
			e.preventDefault();
			setActiveIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setActiveIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
		}
	};

	if (variant === "hero") {
		const suggestionsVisible = showSuggestions && trimmedQuery.length >= minQueryLength;
		const dropdownActive = isCategoryOpen || suggestionsVisible;
		const resolvedTotal = typeof totalCount === "number" ? totalCount : suggestions.length;

		return (
			<div
				ref={containerRef}
				id="hero-search-container"
				data-dropdown-zone="hero-search"
				onPointerDown={onPointerDownContainer}
				className={`relative w-full transition-[max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
					isExpanded ? "max-w-[740px]" : "max-w-[660px]"
				} ${dropdownActive ? "dropdown-active" : ""}`}
			>
				<form
					ref={formRef}
					id="hero-search-form"
					onSubmit={handleSubmit}
					className="search-shell w-full h-[60px] sm:h-[64px] flex items-center pl-4 sm:pl-5 pr-2"
				>
					<CategoryDropdown
						variant="hero"
						categories={categories}
						activeCategory={activeCategory}
						isOpen={isCategoryOpen}
						onToggle={onToggleCategory}
						onSelect={(cat) => {
							onSelectCategory(cat);
							inputRef.current?.focus();
						}}
						wrapperId="hero-category-wrapper"
						menuId="hero-category-menu"
						hideMenu
					/>

					<input
						ref={inputRef}
						id="hero-search-input"
						type="text"
						value={query}
						onChange={(e) => onQueryChange(e.target.value)}
						onFocus={onFocusInput}
						onKeyDown={handleInputKeyDown}
						autoComplete="off"
						aria-label="Search tracked products"
						aria-expanded={suggestionsVisible}
						aria-autocomplete="list"
						className="daam-search-input w-full px-4 text-[15px] placeholder-[var(--ink-muted)] font-normal"
						placeholder={placeholder ?? "Search products, brands or anything you need..."}
					/>

					<button
						type="submit"
						className="btn-dark-pill w-[46px] h-[46px] shrink-0 !p-0"
						title="Search across stores"
						aria-label="Search"
					>
						<svg
							className="w-5 h-5"
							fill="none"
							stroke="currentColor"
							strokeWidth={2.1}
							viewBox="0 0 24 24"
							aria-hidden="true"
						>
							<circle cx="11" cy="11" r="6.5" />
							<path strokeLinecap="round" d="M19.5 19.5l-3.8-3.8" />
						</svg>
					</button>
				</form>

				{isCategoryOpen && (
					<CategoryDropdownMenu
						categories={categories}
						activeCategory={activeCategory}
						onSelect={(cat) => {
							onSelectCategory(cat);
							inputRef.current?.focus();
						}}
						variant="hero"
						menuId="hero-category-menu"
					/>
				)}

				{suggestionsVisible && (
					<div
						id="hero-search-suggestions"
						role="listbox"
						aria-label="Live catalog suggestions"
						onClick={(e) => e.stopPropagation()}
						className="dropdown-popover-left absolute left-0 right-0 top-[72px] liquid-glass-strong rounded-[22px] flex flex-col overflow-hidden text-left"
					>
						<div className="max-h-[min(28vh,260px)] overflow-y-auto overscroll-contain p-2 space-y-0.5">
							{isLoading ? (
								<div className="space-y-2 p-2">
									<div className="text-[12px] font-medium ink-secondary px-2">
										Searching live catalog…
									</div>
									{[0, 1, 2].map((idx) => (
										<div key={idx} className="daam-shimmer h-11 w-full rounded-full" />
									))}
								</div>
							) : error ? (
								<div className="flex items-center justify-between gap-3 px-4 py-3">
									<span className="text-[13px] text-negative">{error}</span>
									{onRetry && (
										<button
											type="button"
											onClick={onRetry}
											className="btn-light-pill h-[32px] px-3.5 text-[12px]"
										>
											Retry
										</button>
									)}
								</div>
							) : suggestions.length > 0 ? (
								suggestions.map((p, idx) => {
									const prices = Object.values(p.storePriceMap).filter(
										(v) => typeof v === "number" && Number.isFinite(v) && v > 0,
									);
									const minPrice = prices.length ? formatINR(Math.min(...prices)) : "";
									const isHighlighted = idx === activeIndex;
									return (
										<button
											key={p.id}
											type="button"
											role="option"
											aria-selected={isHighlighted}
											onClick={() => {
												if (onSelectSuggestion) onSelectSuggestion(p);
												else onSubmit(p.name);
											}}
											className={`w-full px-4 py-2.5 rounded-full flex items-center justify-between transition text-left cursor-pointer ${
												isHighlighted
													? "bg-black/5 dark:bg-white/10"
													: "hover:bg-black/5 dark:hover:bg-white/10"
											}`}
										>
											<span className="min-w-0">
												<span className="block text-[13.5px] font-semibold ink-primary truncate">
													{cleanDisplayTitle(p.name)}
												</span>
												<span className="block text-[11.5px] ink-secondary truncate">
													{p.variant}
												</span>
											</span>
											{minPrice ? (
												<span className="text-[12.5px] font-semibold ink-primary shrink-0 ml-3">
													{minPrice}
												</span>
											) : (
												<span className="text-[11.5px] ink-muted shrink-0 ml-3">
													Price unavailable
												</span>
											)}
										</button>
									);
								})
							) : (
								<div className="px-4 py-3 text-[12.5px] ink-secondary">
									No tracked products matched &ldquo;{trimmedQuery}&rdquo;. Press Enter to view
									all results.
								</div>
							)}
						</div>

						{!isLoading && !error && resolvedTotal > suggestions.length && (
							<button
								type="button"
								onClick={() => onSubmit(trimmedQuery)}
								style={{ background: "var(--popover-surface)" }}
								className="shrink-0 w-full border-t hairline-border px-4 py-3 text-left flex items-center justify-between hover:opacity-80 transition cursor-pointer"
							>
								<span className="text-[13px] font-semibold ink-primary truncate pr-3">
									View all {resolvedTotal} results for &ldquo;{trimmedQuery}&rdquo;
								</span>
								<span className="text-[13px] ink-secondary shrink-0">→</span>
							</button>
						)}
					</div>
				)}
			</div>
		);
	}

	return (
		<div
			id="nav-compact-search"
			data-dropdown-zone="header-category"
			className="relative flex-1 max-w-[440px] min-w-[240px]"
		>
			<form
				ref={formRef}
				id="header-search-form"
				onSubmit={handleSubmit}
				className="search-shell h-[42px] w-full pl-3.5 pr-3 flex items-center gap-2.5"
			>
				<CategoryDropdown
					variant="compact"
					categories={categories}
					activeCategory={activeCategory}
					isOpen={isCategoryOpen}
					onToggle={onToggleCategory}
					onSelect={(cat) => {
						onSelectCategory(cat);
						inputRef.current?.focus();
					}}
					wrapperId="header-category-wrapper"
					menuId="header-category-menu"
					hideMenu
				/>

				<div className="flex items-center gap-2 flex-1 min-w-0">
					<svg
						className="w-4 h-4 ink-secondary shrink-0"
						fill="none"
						stroke="currentColor"
						strokeWidth={2}
						viewBox="0 0 24 24"
						aria-hidden="true"
					>
						<circle cx="11" cy="11" r="6.5" />
						<path strokeLinecap="round" d="M19.5 19.5l-3.8-3.8" />
					</svg>
					<input
						ref={inputRef}
						id="header-search-input"
						type="text"
						value={query}
						onChange={(e) => onQueryChange(e.target.value)}
						onFocus={onFocusInput}
						className="daam-search-input w-full min-w-0 text-[13.5px] font-medium placeholder-[var(--ink-muted)] truncate"
						placeholder={placeholder ?? "Search products, brands..."}
					/>
				</div>

				{trimmedQuery.length > 0 && onClear && (
					<button
						type="button"
						id="header-clear-search"
						onClick={onClear}
						className="text-[12px] font-medium ink-muted hover:opacity-75 px-1 cursor-pointer shrink-0"
						aria-label="Clear search"
					>
						✕
					</button>
				)}
			</form>

			{isCategoryOpen && (
				<CategoryDropdownMenu
					categories={categories}
					activeCategory={activeCategory}
					onSelect={(cat) => {
						onSelectCategory(cat);
						inputRef.current?.focus();
					}}
					variant="compact"
					menuId="header-category-menu"
				/>
			)}
		</div>
	);
}
