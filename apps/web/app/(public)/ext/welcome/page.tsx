import { Suspense } from "react";
import type { Metadata } from "next";
import { ExtWelcomeView } from "@/src/components/ext/ExtWelcomeView";
import { Skeleton } from "@/src/components/ui/skeleton";

export const metadata: Metadata = {
	title: "Welcome to Daam",
	description: "Daam browser extension onboarding and quick-start guide.",
	robots: {
		index: false,
		follow: false,
	},
};

export default function ExtWelcomePage() {
	return (
		<Suspense
			fallback={
				<main className="mx-auto flex w-full max-w-[540px] flex-1 flex-col justify-center px-5 py-12 sm:px-6">
					<Skeleton className="h-[420px] w-full rounded-[28px]" />
				</main>
			}
		>
			<ExtWelcomeView />
		</Suspense>
	);
}
