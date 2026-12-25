import { Suspense } from "react";
import type { Metadata } from "next";
import { ExtUninstallView } from "@/src/components/ext/ExtUninstallView";
import { Skeleton } from "@/src/components/ui/skeleton";

export const metadata: Metadata = {
	title: "Uninstall Feedback — Daam",
	description: "Share anonymous feedback on why you uninstalled the Daam extension.",
	robots: {
		index: false,
		follow: false,
	},
};

export default function ExtUninstallPage() {
	return (
		<Suspense
			fallback={
				<main className="mx-auto flex w-full max-w-[540px] flex-1 flex-col justify-center px-5 py-12 sm:px-6">
					<Skeleton className="h-[460px] w-full rounded-[28px]" />
				</main>
			}
		>
			<ExtUninstallView />
		</Suspense>
	);
}
