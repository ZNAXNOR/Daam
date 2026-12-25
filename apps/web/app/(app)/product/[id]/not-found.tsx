import Link from "next/link";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";

export default function ProductNotFound() {
	return (
		<main className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center px-6 py-16">
			<Card className="w-full p-8 text-center">
				<CardContent className="flex flex-col items-center gap-3 p-0">
					<h1 className="font-display text-3xl font-semibold text-ink">
						Product not found
					</h1>
					<p className="text-sm text-ink-secondary">
						This product is not currently in our tracked Neon catalog.
					</p>
					<div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
						<Button asChild variant="outline">
							<Link href="/results">Browse Results</Link>
						</Button>
						<Button asChild>
							<Link href="/search">Back to Search</Link>
						</Button>
					</div>
				</CardContent>
			</Card>
		</main>
	);
}
