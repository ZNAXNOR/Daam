"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, ExternalLink } from "lucide-react";

const UNINSTALL_REASONS = [
	"Missing stores I use",
	"Prices didn't match checkout",
	"Too slow or buggy",
	"Didn't use it often",
	"Other",
] as const;

type UninstallReason = (typeof UNINSTALL_REASONS)[number];

const REINSTALL_URL =
	process.env.NEXT_PUBLIC_EXTENSION_URL || "https://github.com/ZNAXNOR/Daam";

export function ExtUninstallView() {
	const searchParams = useSearchParams();
	const rawVersion = searchParams.get("v")?.trim() ?? "";
	const extensionVersion = rawVersion.slice(0, 32);

	const [selectedReason, setSelectedReason] = useState<UninstallReason | null>(null);
	const [comment, setComment] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [submitted, setSubmitted] = useState(false);

	const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (isSubmitting || submitted) return;
		setError(null);

		const trimmedComment = comment.trim();
		if (!selectedReason && !trimmedComment) {
			setError("Please select a reason or share a short note before submitting.");
			return;
		}

		setIsSubmitting(true);
		try {
			const response = await fetch("/api/v1/feedback/uninstall", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					reason: selectedReason ?? "Other",
					comment: trimmedComment || undefined,
					extensionVersion: extensionVersion || undefined,
				}),
			});

			if (!response.ok) {
				const body = (await response.json().catch(() => ({}))) as {
					error?: string;
				};
				setError(body.error || "Could not record feedback. Please try again.");
				return;
			}

			setSubmitted(true);
		} catch {
			setError("Network error while sending feedback. Please try again.");
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<main className="mx-auto flex w-full max-w-[540px] flex-1 flex-col justify-center px-5 py-12 sm:px-6">
			<section className="liquid-glass-strong w-full rounded-[28px] p-8 sm:p-9">
				{submitted ? (
					<div className="py-4 text-center">
						<div className="btn-dark-pill size-11 !p-0 mx-auto mb-4 pointer-events-none">
							<Check className="size-5" strokeWidth={2.4} />
						</div>
						<h1 className="font-display text-[26px] font-semibold tracking-[-0.02em] ink-primary mb-2">
							Thanks for the feedback.
						</h1>
						<p className="text-[14px] ink-secondary mb-6">
							Your response has been recorded anonymously.
						</p>
						<div className="flex flex-wrap items-center justify-center gap-2.5">
							<Link
								href="/"
								className="btn-dark-pill h-[40px] px-5 text-[13px] no-underline"
							>
								Go to Homepage
							</Link>
							<a
								href={REINSTALL_URL}
								target="_blank"
								rel="noopener noreferrer"
								className="btn-light-pill h-[40px] px-4 text-[12.5px] no-underline"
							>
								<span>Removed by accident?</span>
								<ExternalLink className="size-3.5 opacity-70" aria-hidden="true" />
							</a>
						</div>
					</div>
				) : (
					<form onSubmit={handleSubmit} noValidate>
						<h1 className="font-display text-[28px] sm:text-[30px] font-semibold leading-tight tracking-[-0.025em] ink-primary mb-1.5">
							Why did you uninstall Daam?
						</h1>
						<p className="text-[14px] ink-secondary leading-relaxed mb-6">
							One quick anonymous answer helps us improve store coverage and accuracy.
						</p>

						<div className="space-y-2 mb-5">
							{UNINSTALL_REASONS.map((reason) => {
								const isSelected = selectedReason === reason;
								return (
									<button
										key={reason}
										type="button"
										onClick={() => {
											setSelectedReason(reason);
											setError(null);
										}}
										disabled={isSubmitting}
										aria-pressed={isSelected}
										className={`btn-light-pill w-full !justify-between h-[42px] px-5 text-[13.5px] ${
											isSelected ? "active-glass-box font-semibold" : ""
										}`}
									>
										<span>{reason}</span>
										<span
											aria-hidden="true"
											className={`size-4 rounded-full border flex items-center justify-center text-[10px] ${
												isSelected
													? "border-primary bg-primary text-on-primary"
													: "hairline-border"
											}`}
										>
											{isSelected ? "✓" : ""}
										</span>
									</button>
								);
							})}
						</div>

						<div className="mb-3">
							<textarea
								rows={3}
								maxLength={1000}
								value={comment}
								onChange={(e) => {
									setComment(e.target.value);
									if (error) setError(null);
								}}
								disabled={isSubmitting}
								placeholder="Optional note (no personal info)..."
								className="w-full rounded-[20px] subtle-glass p-4 text-[13.5px] ink-primary placeholder:text-ink-muted focus:outline-none"
							/>
						</div>

						{error && (
							<p role="alert" className="text-[12.5px] text-negative font-medium mb-4">
								{error}
							</p>
						)}

						<div className="flex items-center justify-between gap-3 pt-2">
							<Link
								href="/"
								className="text-[13px] font-medium ink-secondary hover:underline no-underline"
							>
								Skip
							</Link>
							<button
								type="submit"
								disabled={isSubmitting}
								className="btn-dark-pill h-[42px] px-6 text-[13.5px] disabled:opacity-50"
							>
								<span>{isSubmitting ? "Submitting…" : "Submit"}</span>
							</button>
						</div>

						<div className="mt-6 pt-4 border-t hairline-border text-center">
							<a
								href={REINSTALL_URL}
								target="_blank"
								rel="noopener noreferrer"
								className="inline-flex items-center gap-1.5 text-xs font-medium ink-secondary hover:underline no-underline"
							>
								<span>Removed by accident? Reinstall Daam</span>
								<ExternalLink className="size-3 opacity-70" aria-hidden="true" />
							</a>
						</div>
					</form>
				)}
			</section>
		</main>
	);
}
