/**
 * Replica of the extension's Layer 1 chip (apps/extension/src/ui/components/Chip.ts),
 * for illustrations on the landing page. It is not interactive.
 */

/** Mirrors `ProductVerdictTone` in @daam/contracts. */
export type VerdictTone = "positive" | "neutral" | "warning" | "negative";

const TONE_DOT_CLASS: Record<VerdictTone, string> = {
	positive: "bg-positive",
	neutral: "bg-ink-muted",
	warning: "bg-warning",
	negative: "bg-negative",
};

interface VerdictChipProps {
	tone: VerdictTone;
	label: string;
	/** Second line of the chip; the extension shows the current price here. */
	detail?: string;
}

export function VerdictChip({ tone, label, detail }: VerdictChipProps) {
	return (
		<span className="inline-flex min-h-[38px] items-center gap-[9px] rounded-lg border border-hairline-strong bg-surface px-3 py-[5px] text-ink shadow-[0_1px_3px_rgb(23_35_27/10%)]">
			<span className={`h-2 w-2 flex-none rounded-full ${TONE_DOT_CLASS[tone]}`} />
			<span className="flex flex-col leading-[1.15]">
				<strong className="text-xs font-bold">{label}</strong>
				{detail ? (
					<span className="mt-[3px] text-[11px] text-ink-secondary">{detail}</span>
				) : null}
			</span>
		</span>
	);
}
