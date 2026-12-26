"use client";

import { useEffect, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { formatMarketplaceName } from "@/lib/adapters/catalogAdapter";

export interface FilterFacet {
	value: string;
	count: number;
}

export interface FilterSidebarProps {
	brandFacets: readonly FilterFacet[];
	selectedBrands: ReadonlySet<string>;
	onToggleBrand: (brand: string, checked: boolean) => void;
	storeFacets: readonly FilterFacet[];
	selectedStores: ReadonlySet<string>;
	onToggleStore: (store: string, checked: boolean) => void;
	minPrice: string;
	maxPrice: string;
	onPriceRangeChange: (min: string, max: string) => void;
	inStockOnly: boolean;
	onToggleInStock: () => void;
	activeFilterCount: number;
	onResetFilters: () => void;
}

/**
 * Responsive left filter sidebar for `/results`: always visible on desktop (`lg+`)
 * and collapsible drawer on smaller viewports. Populated dynamically from live Neon rows.
 */
export function FilterSidebar({
	brandFacets,
	selectedBrands,
	onToggleBrand,
	storeFacets,
	selectedStores,
	onToggleStore,
	minPrice,
	maxPrice,
	onPriceRangeChange,
	inStockOnly,
	onToggleInStock,
	activeFilterCount,
	onResetFilters,
}: FilterSidebarProps) {
	const [mobileOpen, setMobileOpen] = useState(false);
	const [draftMin, setDraftMin] = useState(minPrice);
	const [draftMax, setDraftMax] = useState(maxPrice);

	useEffect(() => {
		setDraftMin(minPrice);
	}, [minPrice]);

	useEffect(() => {
		setDraftMax(maxPrice);
	}, [maxPrice]);

	const commitPriceBounds = () => {
		const cleanMin = draftMin.trim();
		const cleanMax = draftMax.trim();
		if (cleanMin && cleanMax) {
			const lo = Number(cleanMin);
			const hi = Number(cleanMax);
			if (Number.isFinite(lo) && Number.isFinite(hi) && lo > hi) {
				onPriceRangeChange(cleanMax, cleanMin);
				return;
			}
		}
		onPriceRangeChange(cleanMin, cleanMax);
	};

	const filtersBody = (
		<div className="space-y-5">
			{/* In-Stock Only Toggle */}
			<div className="flex items-center justify-between gap-3 pb-4 border-b hairline-border">
				<div>
					<div className="text-[13px] font-semibold ink-primary">In stock only</div>
					<div className="text-[11px] ink-muted">Hide unavailable listings</div>
				</div>
				<button
					type="button"
					role="switch"
					aria-checked={inStockOnly}
					aria-label="Show in-stock products only"
					onClick={onToggleInStock}
					className="pill-switch"
				>
					<span className="pill-switch-thumb" />
				</button>
			</div>

			{/* Price Range */}
			<div className="pb-5 border-b hairline-border">
				<div className="text-[13px] font-semibold ink-primary mb-2.5">Price range</div>
				<div className="grid grid-cols-2 gap-2.5">
					<label className="min-w-0">
						<span className="block text-[10.5px] font-medium ink-muted mb-1">Min</span>
						<span className="subtle-glass flex items-center h-[36px] rounded-full px-3">
							<span className="text-[11px] ink-muted mr-1">₹</span>
							<input
								id="price-min-input"
								type="number"
								min={0}
								step={100}
								placeholder="0"
								value={draftMin}
								onChange={(e) => setDraftMin(e.target.value)}
								onBlur={commitPriceBounds}
								onKeyDown={(e) => {
									if (e.key === "Enter") commitPriceBounds();
								}}
								className="w-full min-w-0 bg-transparent border-0 text-[12px] font-semibold ink-primary placeholder-[var(--ink-muted)] focus:outline-none"
							/>
						</span>
					</label>
					<label className="min-w-0">
						<span className="block text-[10.5px] font-medium ink-muted mb-1">Max</span>
						<span className="subtle-glass flex items-center h-[36px] rounded-full px-3">
							<span className="text-[11px] ink-muted mr-1">₹</span>
							<input
								id="price-max-input"
								type="number"
								min={0}
								step={100}
								placeholder="Any"
								value={draftMax}
								onChange={(e) => setDraftMax(e.target.value)}
								onBlur={commitPriceBounds}
								onKeyDown={(e) => {
									if (e.key === "Enter") commitPriceBounds();
								}}
								className="w-full min-w-0 bg-transparent border-0 text-[12px] font-semibold ink-primary placeholder-[var(--ink-muted)] focus:outline-none"
							/>
						</span>
					</label>
				</div>
			</div>

			{/* Brand Filter */}
			<div className="pb-5 border-b hairline-border">
				<div className="text-[13px] font-semibold ink-primary mb-2.5">Brand</div>
				<div id="brand-filters-list" className="space-y-1.5 text-[13px] max-h-[220px] overflow-y-auto pr-1">
					{brandFacets.length === 0 ? (
						<p className="text-[12px] ink-muted">No brand filters for this search.</p>
					) : (
						brandFacets.map(({ value, count }) => {
							const checked = selectedBrands.has(value);
							return (
								<label
									key={value}
									className="flex items-center gap-2.5 cursor-pointer select-none py-0.5"
								>
									<input
										type="checkbox"
										className="rounded accent-current"
										checked={checked}
										onChange={(e) => onToggleBrand(value, e.target.checked)}
									/>
									<span className={`truncate ${checked ? "font-semibold ink-primary" : "ink-secondary"}`}>
										{value} <span className="ink-muted">({count})</span>
									</span>
								</label>
							);
						})
					)}
				</div>
			</div>

			{/* Stores Filter */}
			<div>
				<div className="text-[13px] font-semibold ink-primary mb-2.5">Stores</div>
				<div id="store-filters-list" className="space-y-1.5 text-[13px] max-h-[220px] overflow-y-auto pr-1">
					{storeFacets.length === 0 ? (
						<p className="text-[12px] ink-muted">No store filters available.</p>
					) : (
						storeFacets.map(({ value, count }) => {
							const checked = selectedStores.has(value);
							return (
								<label
									key={value}
									className="flex items-center gap-2.5 cursor-pointer select-none py-0.5"
								>
									<input
										type="checkbox"
										className="rounded accent-current"
										checked={checked}
										onChange={(e) => onToggleStore(value, e.target.checked)}
									/>
									<span className={`truncate ${checked ? "font-semibold ink-primary" : "ink-secondary"}`}>
										{formatMarketplaceName(value)} <span className="ink-muted">({count})</span>
									</span>
								</label>
							);
						})
					)}
				</div>
			</div>
		</div>
	);

	return (
		<aside className="w-full lg:w-[252px] shrink-0 lg:sticky lg:top-[96px] lg:max-h-[calc(100svh-116px)] lg:overflow-y-auto liquid-glass rounded-[24px] p-5">
			{/* Desktop Header */}
			<div className="hidden lg:flex items-center justify-between pb-3.5 mb-4 border-b hairline-border">
				<span className="text-[15px] font-semibold ink-primary">
					Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
				</span>
				{activeFilterCount > 0 && (
					<button
						type="button"
						onClick={onResetFilters}
						className="text-[12px] ink-secondary underline font-medium hover:opacity-75 transition cursor-pointer"
					>
						Reset Filters
					</button>
				)}
			</div>

			{/* Mobile Collapsible Header */}
			<div className="flex lg:hidden items-center justify-between gap-2">
				<button
					type="button"
					onClick={() => setMobileOpen((prev) => !prev)}
					aria-expanded={mobileOpen}
					className="flex items-center gap-2 text-[14px] font-semibold ink-primary cursor-pointer"
				>
					<SlidersHorizontal className="size-4" aria-hidden="true" />
					<span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
					<ChevronDown
						className={`size-4 ink-secondary transition-transform duration-200 ${
							mobileOpen ? "rotate-180" : ""
						}`}
						aria-hidden="true"
					/>
				</button>
				{activeFilterCount > 0 && (
					<button
						type="button"
						onClick={onResetFilters}
						className="text-[12px] ink-secondary underline font-medium hover:opacity-75 transition cursor-pointer"
					>
						Reset
					</button>
				)}
			</div>

			{/* Always visible on lg+, collapsible on mobile */}
			<div className={`${mobileOpen ? "block mt-4 pt-4 border-t hairline-border" : "hidden"} lg:block lg:mt-0 lg:pt-0 lg:border-0`}>
				{filtersBody}
			</div>
		</aside>
	);
}
