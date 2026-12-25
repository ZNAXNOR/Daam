import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/src/components/auth/AuthForm";
import { Skeleton } from "@/src/components/ui/skeleton";

export const metadata: Metadata = {
	title: "Create account — Daam",
	description: "Create a Daam account.",
};

export default function SignUpPage() {
	return (
		<Suspense
			fallback={
				<main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12 sm:py-16">
					<Skeleton className="h-[440px] w-full rounded-2xl" />
				</main>
			}
		>
			<AuthForm mode="sign-up" />
		</Suspense>
	);
}
