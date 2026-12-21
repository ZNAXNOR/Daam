'use client';

import { buildSnapshotRows, SCHEMA_PREVIEW_JSON, type SnapshotPeriod } from '@/lib/api';
import { copyToClipboardSafe } from '@/lib/format';
import { useDaam } from '@/context/DaamContext';

const SNAPSHOT_CARDS: readonly {
  period: SnapshotPeriod;
  title: string;
  badge: string;
  description: string;
}[] = [
  {
    period: 'weekly',
    title: 'Weekly Snapshot',
    badge: '7 days',
    description: 'Latest rolling 7-day cross-retailer price observations across active SKUs.',
  },
  {
    period: 'monthly',
    title: 'Monthly Snapshot',
    badge: '30 days',
    description: 'Consolidated monthly rollup capturing sale cycles, dips, and stock deltas.',
  },
  {
    period: 'annual',
    title: 'Annual Archive',
    badge: '365 days',
    description: 'Full-year historical price index for longitudinal inflation and category analysis.',
  },
];

export default function DataPage() {
  const { activeLocation, showToast } = useDaam();

  const downloadDatasetSnapshot = (period: SnapshotPeriod, format: 'json' | 'csv') => {
    const activePin = activeLocation?.pincode || '400710';
    const rows = buildSnapshotRows(period, activePin);
    let content = '';
    let mime = 'application/json';

    if (format === 'json') {
      content = JSON.stringify(
        {
          dataset: `daam_${period}_price_index`,
          generated_at_utc: new Date().toISOString(),
          record_count: rows.length,
          records: rows,
        },
        null,
        2,
      );
    } else {
      mime = 'text/csv;charset=utf-8;';
      const headers = Object.keys(rows[0] ?? {}) as (keyof (typeof rows)[number])[];
      const escapeCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      content = [
        headers.join(','),
        ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(',')),
      ].join('\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `daam-${period}-snapshot.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloaded ${period} ${format.toUpperCase()} snapshot`);
  };

  const handleCopySchema = async () => {
    const ok = await copyToClipboardSafe(SCHEMA_PREVIEW_JSON);
    showToast(ok ? 'Schema JSON copied' : 'Could not copy to clipboard');
  };

  return (
    <main
      id="view-data"
      className="view-section flex-1 w-full max-w-[1040px] mx-auto px-5 sm:px-8 pt-6 pb-16 space-y-6"
    >
      <div className="liquid-glass rounded-[28px] p-7 sm:p-9">
        <span className="inline-flex subtle-glass rounded-full px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider ink-secondary mb-3">
          Open Data
        </span>
        <h1 className="text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] ink-primary leading-tight mb-2">
          Daam Price Index Snapshots
        </h1>
        <p className="text-[14.5px] ink-secondary leading-relaxed max-w-[660px] mb-7">
          Download structured, anonymized multi-store pricing archives in JSON or CSV. Updated on a
          fixed schedule for researchers, developers, and price-transparency audits.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SNAPSHOT_CARDS.map((card) => (
            <div
              key={card.period}
              className="subtle-glass rounded-[22px] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[15px] font-semibold ink-primary">{card.title}</span>
                  <span className="liquid-glass rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ink-secondary">
                    {card.badge}
                  </span>
                </div>
                <p className="text-[12.5px] ink-secondary leading-relaxed">{card.description}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => downloadDatasetSnapshot(card.period, 'json')}
                  className="btn-dark-pill flex-1 h-[36px] text-[12px]"
                >
                  JSON ↓
                </button>
                <button
                  type="button"
                  onClick={() => downloadDatasetSnapshot(card.period, 'csv')}
                  className="btn-light-pill flex-1 h-[36px] text-[12px]"
                >
                  CSV ↓
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Schema Preview Card */}
      <div className="liquid-glass rounded-[28px] p-7 sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-[18px] font-bold ink-primary">Schema Preview</h2>
            <p className="text-[13px] ink-secondary mt-0.5">
              Standardized flat record format across all JSON &amp; CSV exports.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopySchema()}
            className="btn-light-pill h-[36px] px-4 text-[12px]"
          >
            Copy JSON
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 overflow-x-auto subtle-glass rounded-[20px] p-4">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b hairline-border ink-muted">
                  <th className="pb-2 font-semibold">Field</th>
                  <th className="pb-2 font-semibold">Type</th>
                  <th className="pb-2 font-semibold">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y hairline-border ink-secondary">
                <tr>
                  <td className="py-2 font-mono ink-primary">product_id</td>
                  <td className="py-2">string</td>
                  <td className="py-2">Canonical SKU slug</td>
                </tr>
                <tr>
                  <td className="py-2 font-mono ink-primary">canonical_title</td>
                  <td className="py-2">string</td>
                  <td className="py-2">Normalized product &amp; variant title</td>
                </tr>
                <tr>
                  <td className="py-2 font-mono ink-primary">retailer</td>
                  <td className="py-2">string</td>
                  <td className="py-2">Store identifier (e.g. amazon)</td>
                </tr>
                <tr>
                  <td className="py-2 font-mono ink-primary">price_inr</td>
                  <td className="py-2">integer</td>
                  <td className="py-2">Observed price in INR</td>
                </tr>
                <tr>
                  <td className="py-2 font-mono ink-primary">delivery_inr</td>
                  <td className="py-2">integer</td>
                  <td className="py-2">Standard delivery charge in INR</td>
                </tr>
                <tr>
                  <td className="py-2 font-mono ink-primary">region_pincode</td>
                  <td className="py-2">string</td>
                  <td className="py-2">6-digit Indian postal PIN</td>
                </tr>
                <tr>
                  <td className="py-2 font-mono ink-primary">captured_at_utc</td>
                  <td className="py-2">ISO-8601</td>
                  <td className="py-2">UTC capture timestamp</td>
                </tr>
              </tbody>
            </table>
          </div>

          <pre
            id="schema-json-preview"
            className="lg:col-span-6 subtle-glass rounded-[20px] p-4 text-[12px] leading-relaxed ink-primary overflow-x-auto font-mono"
          >
            {SCHEMA_PREVIEW_JSON}
          </pre>
        </div>
      </div>
    </main>
  );
}

