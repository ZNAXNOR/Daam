import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/src/components/auth/AuthForm";
import { Skeleton } from "@/src/components/ui/skeleton";

export const metadata: Metadata = {
	title: "Sign in — Daam",
	description: "Sign in to your Daam account.",
};

export default function SignInPage() {
	return (
		<Suspense
			fallback={
				<main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12 sm:py-16">
					<Skeleton className="h-[380px] w-full rounded-2xl" />
				</main>
			}
		>
			<AuthForm mode="sign-in" />
		</Suspense>
	);
}
