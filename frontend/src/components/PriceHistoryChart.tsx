'use client';

import { useMemo } from 'react';
import type { PriceHistoryPoint, TimeframePeriod } from '@/lib/api';

const DEFAULT_TIMEFRAMES: readonly TimeframePeriod[] = ['1M', '3M', '6M', '1Y'];

export interface PriceHistoryChartProps {
  points: readonly PriceHistoryPoint[];
  storeLabel: string;
  timeframe: TimeframePeriod;
  onTimeframeChange: (period: TimeframePeriod) => void;
  timeframes?: readonly TimeframePeriod[];
}

/**
 * Zero-dependency inline SVG price trend chart with timeframe selector pills.
 * Accepts either mock or live API `PriceHistoryPoint[]` series.
 */
export function PriceHistoryChart({
  points,
  storeLabel,
  timeframe,
  onTimeframeChange,
  timeframes = DEFAULT_TIMEFRAMES,
}: PriceHistoryChartProps) {
  const chart = useMemo(() => {
    const vals = points.length ? points.map((p) => p.price) : [0];
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = Math.max(1, max - min);
    const n = vals.length;
    const pts = vals.map((v, i) => ({
      x: 8 + (i * 264) / Math.max(1, n - 1),
      y: 78 - ((v - min) / range) * 52,
    }));
    const line = pts
      .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L272 84 L8 84 Z`;
    const last = pts[n - 1] ?? { x: 272, y: 30 };
    return { line, area, cx: last.x, cy: last.y };
  }, [points]);

  return (
    <div className="mt-4 rounded-[20px] subtle-glass p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <div className="text-[13px] font-semibold ink-primary">Price History</div>
          <div
            id="modal-chart-store-label"
            className="text-[11px] ink-secondary font-normal mt-0.5"
          >
            {storeLabel || 'Best Store'} · {timeframe} trend
          </div>
        </div>
        <div className="flex items-center gap-1 subtle-glass rounded-full p-1 text-[10.5px] font-semibold">
          {timeframes.map((period) => (
            <button
              key={period}
              type="button"
              onClick={() => onTimeframeChange(period)}
              className={`modal-tf-btn px-2.5 py-1 rounded-full cursor-pointer ${
                timeframe === period ? 'btn-dark-pill' : ''
              }`}
            >
              {period}
            </button>
          ))}
        </div>
      </div>
      <svg
        className="w-full h-[96px] overflow-visible"
        viewBox="0 0 280 96"
        role="img"
        aria-label="Price history chart"
      >
        <g stroke="var(--chart-grid)" strokeDasharray="3 4">
          <line x1="8" y1="16" x2="272" y2="16" />
          <line x1="8" y1="48" x2="272" y2="48" />
          <line x1="8" y1="80" x2="272" y2="80" />
        </g>
        <path
          id="demo-history-area"
          d={chart.area}
          fill="var(--ink-primary)"
          fillOpacity="0.07"
        />
        <path
          id="demo-history-line"
          d={chart.line}
          fill="none"
          stroke="var(--chart-stroke)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          id="demo-history-dot"
          cx={chart.cx}
          cy={chart.cy}
          r="4"
          fill="var(--chart-stroke)"
          stroke="var(--bg-canvas)"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}
