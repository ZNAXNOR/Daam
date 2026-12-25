"use client";

import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";

export default function DataError({
	reset,
}: {
	error: Error & { digest?: string };
	reset: () => void;
}) {
	return (
		<main className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center px-6 py-16">
			<Card className="w-full p-8 text-center">
				<CardContent className="flex flex-col items-center gap-3 p-0">
					<AlertCircle className="size-7 text-negative" />
					<h1 className="font-display text-2xl font-semibold text-ink">
						Unable to load Open Data
					</h1>
					<p className="text-sm text-ink-secondary">
						There was a temporary issue querying the Neon catalog stats. Please try again.
					</p>
					<div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
						<Button type="button" onClick={reset}>
							Retry
						</Button>
						<Button asChild variant="outline">
							<Link href="/search">Back to Search</Link>
						</Button>
					</div>
				</CardContent>
			</Card>
		</main>
	);
}
