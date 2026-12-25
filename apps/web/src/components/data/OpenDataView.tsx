"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ProductRow } from "@daam/contracts";
import { Check, Copy, Download } from "lucide-react";
import { formatMarketplaceName } from "@/lib/adapters/catalogAdapter";
import { copyToClipboardSafe, formatINR } from "@/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Separator } from "@/src/components/ui/separator";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/src/components/ui/table";

export interface OpenDataStats {
	totalProducts: number;
	totalSnapshots: number;
	activeMarketplaces: number;
}

interface OpenDataViewProps {
	stats: OpenDataStats;
	sampleRows: ProductRow[];
}

const DAILY_ARCHIVE_SCHEMA = `{
  "archive_pattern": "daam-daily-YYYY-MM-DD.csv",
  "columns": [
    { "name": "product_id", "type": "string", "description": "Canonical store product ID (ASIN, FSN, SKU)" },
    { "name": "platform", "type": "string", "description": "Normalized marketplace identifier" },
    { "name": "title", "type": "string", "description": "Observed product title" },
    { "name": "deal_price", "type": "integer", "description": "Headline selling price in INR" },
    { "name": "mrp", "type": "integer | null", "description": "Strikethrough list price / MRP if present" },
    { "name": "seller_id", "type": "string", "description": "Observed merchant identifier" },
    { "name": "recorded_at", "type": "ISO-8601 timestamp", "description": "UTC observation timestamp" }
  ]
}`;

function hasValidPrice(price: number | null | undefined): price is number {
	return typeof price === "number" && Number.isFinite(price) && price > 0;
}

function formatUpdatedAt(iso: string | null | undefined): string {
	if (!iso) return "—";
	const ms = Date.parse(iso);
	if (!Number.isFinite(ms)) return "—";
	return new Date(ms).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}

function escapeCsvCell(value: unknown): string {
	const raw = value instanceof Date ? value.toISOString() : String(value ?? "");
	// Guard against spreadsheet formula injection (=, +, -, @) while keeping RFC-4180 quoting.
	const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
	return `"${safe.replaceAll('"', '""')}"`;
}

export function OpenDataView({ stats, sampleRows }: OpenDataViewProps) {
	const [copiedSchema, setCopiedSchema] = useState(false);
	const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
		};
	}, []);

	const triggerDownload = (format: "json" | "csv") => {
		if (sampleRows.length === 0) return;

		let content = "";
		let mime = "application/json;charset=utf-8;";

		if (format === "json") {
			content = JSON.stringify(
				{
					dataset: "daam_live_sample",
					generated_at_utc: new Date().toISOString(),
					record_count: sampleRows.length,
					records: sampleRows,
				},
				null,
				2,
			);
		} else {
			mime = "text/csv;charset=utf-8;";
			const headers = [
				"asin_or_sku",
				"marketplace",
				"title",
				"brand",
				"category",
				"current_price",
				"mrp",
				"in_stock",
				"updated_at",
			];
			const lines = sampleRows.map((row) =>
				[
					row.asin_or_sku,
					formatMarketplaceName(row.marketplace),
					row.title,
					row.brand ?? "",
					row.category,
					hasValidPrice(row.current_price) ? row.current_price : "",
					hasValidPrice(row.mrp) ? row.mrp : "",
					row.in_stock,
					row.updated_at,
				]
					.map(escapeCsvCell)
					.join(","),
			);
			content = [headers.map(escapeCsvCell).join(","), ...lines].join("\n");
		}

		const blob = new Blob([content], { type: mime });
		const url = URL.createObjectURL(blob);
		const link = document.createElement("a");
		link.href = url;
		link.download = `daam-live-sample-${sampleRows.length}-rows.${format}`;
		document.body.appendChild(link);
		link.click();
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};

	const handleCopySchema = async () => {
		const ok = await copyToClipboardSafe(DAILY_ARCHIVE_SCHEMA);
		if (!ok) return;
		setCopiedSchema(true);
		if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
		copiedTimerRef.current = setTimeout(() => setCopiedSchema(false), 1800);
	};

	return (
		<main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8 sm:px-10 sm:py-10">
			{/* Header */}
			<section className="flex flex-col gap-3">
				<div>
					<Badge variant="secondary">Open Data</Badge>
				</div>
				<h1 className="font-display text-3xl font-semibold tracking-[-0.025em] text-ink sm:text-4xl">
					Daam Price Index
				</h1>
				<p className="max-w-2xl text-base text-ink-secondary">
					Crowdsourced multi-store price observations from the live Daam catalog. Inspect
					real-time coverage metrics, preview recent observations, or download a live sample.
				</p>
			</section>

			{/* Live Dataset Overview */}
			<section aria-label="Live dataset metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
				<Card>
					<CardContent className="p-5">
						<p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
							Tracked Products
						</p>
						<p className="mt-2 text-3xl font-bold tracking-tight text-ink">
							{stats.totalProducts.toLocaleString("en-IN")}
						</p>
						<p className="mt-1 text-xs text-ink-secondary">
							Unique store listings indexed in Neon
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardContent className="p-5">
						<p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
							Price Snapshots
						</p>
						<p className="mt-2 text-3xl font-bold tracking-tight text-ink">
							{stats.totalSnapshots.toLocaleString("en-IN")}
						</p>
						<p className="mt-1 text-xs text-ink-secondary">
							Write-on-change historical observations
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardContent className="p-5">
						<p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
							Active Marketplaces
						</p>
						<p className="mt-2 text-3xl font-bold tracking-tight text-ink">
							{stats.activeMarketplaces.toLocaleString("en-IN")}
						</p>
						<p className="mt-1 text-xs text-ink-secondary">
							Distinct platforms with tracked listings
						</p>
					</CardContent>
				</Card>
			</section>

			{/* Live Sample Download & Daily Archive Info */}
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Exports &amp; Daily Archives</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-col gap-5">
					<div className="flex flex-col justify-between gap-4 rounded-xl border border-hairline bg-surface-subtle/60 p-4 sm:flex-row sm:items-center">
						<div>
							<p className="text-sm font-semibold text-ink">
								Live Catalog Sample ({sampleRows.length}{" "}
								{sampleRows.length === 1 ? "row" : "rows"})
							</p>
							<p className="mt-0.5 text-xs text-ink-secondary">
								Downloads the exact {sampleRows.length} recent observations shown in the
								preview table below.
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-2 shrink-0">
							<Button
								type="button"
								size="sm"
								disabled={sampleRows.length === 0}
								onClick={() => triggerDownload("json")}
							>
								<Download />
								<span>Download JSON</span>
							</Button>
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={sampleRows.length === 0}
								onClick={() => triggerDownload("csv")}
							>
								<Download />
								<span>Download CSV</span>
							</Button>
						</div>
					</div>

					<Separator />

					<div className="flex flex-col gap-1.5">
						<div className="flex flex-wrap items-center gap-2">
							<span className="text-sm font-semibold text-ink">
								Daily Archive Snapshots
							</span>
							<Badge variant="outline">daam-daily-YYYY-MM-DD.csv</Badge>
						</div>
						<p className="text-xs leading-relaxed text-ink-secondary">
							Full daily snapshots follow the 7-column CSV schema below (
							<code className="font-mono text-ink">
								product_id, platform, title, deal_price, mrp, seller_id, recorded_at
							</code>
							). Public historical archive downloads are coming soon.
						</p>
					</div>
				</CardContent>
			</Card>

			{/* Live Sample Preview Table */}
			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-4">
					<CardTitle className="text-base">
						Recent Tracked Observations (Latest {sampleRows.length})
					</CardTitle>
					<Link
						href="/results"
						className="text-xs font-medium text-ink-secondary underline-offset-4 hover:text-ink hover:underline"
					>
						Browse all →
					</Link>
				</CardHeader>
				<CardContent className="p-0">
					{sampleRows.length === 0 ? (
						<div className="px-6 py-10 text-center text-sm text-ink-secondary">
							No tracked products are in the catalog yet.
						</div>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Product</TableHead>
									<TableHead>Marketplace</TableHead>
									<TableHead>Category</TableHead>
									<TableHead className="text-right">Price</TableHead>
									<TableHead className="text-right">Updated</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{sampleRows.map((row) => {
									const href = `/product/${encodeURIComponent(row.asin_or_sku || String(row.id))}`;
									const marketplaceLabel = formatMarketplaceName(row.marketplace);
									const validPrice = hasValidPrice(row.current_price);

									return (
										<TableRow key={row.id}>
											<TableCell className="max-w-[340px]">
												<Link
													href={href}
													className="block truncate font-medium text-ink underline-offset-4 hover:underline"
												>
													{row.title}
												</Link>
												<span className="font-mono text-xs text-ink-muted">
													{row.asin_or_sku}
												</span>
											</TableCell>
											<TableCell>
												<Badge variant="secondary">{marketplaceLabel}</Badge>
											</TableCell>
											<TableCell className="text-ink-secondary whitespace-nowrap">
												{row.category}
											</TableCell>
											<TableCell className="text-right font-semibold whitespace-nowrap">
												{validPrice ? formatINR(row.current_price) : "—"}
											</TableCell>
											<TableCell className="text-right text-xs text-ink-secondary whitespace-nowrap">
												{formatUpdatedAt(row.updated_at)}
											</TableCell>
										</TableRow>
									);
								})}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			{/* Schema Reference */}
			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-4">
					<CardTitle className="text-base">Daily Export Schema Reference</CardTitle>
					<Button type="button" variant="outline" size="sm" onClick={() => void handleCopySchema()}>
						{copiedSchema ? <Check /> : <Copy />}
						<span>{copiedSchema ? "Copied" : "Copy Schema"}</span>
					</Button>
				</CardHeader>
				<CardContent>
					<pre className="overflow-x-auto rounded-xl border border-hairline bg-surface-subtle/60 p-4 font-mono text-xs leading-relaxed text-ink">
						<code>{DAILY_ARCHIVE_SCHEMA}</code>
					</pre>
				</CardContent>
			</Card>
		</main>
	);
}
