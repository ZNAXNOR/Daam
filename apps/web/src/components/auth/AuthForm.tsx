"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/src/lib/auth/client";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";

export interface AuthFormProps {
	mode: "sign-in" | "sign-up";
}

function sanitizeCallbackUrl(raw: string | null): string {
	if (!raw) return "/search";
	const trimmed = raw.trim();
	if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
		return "/search";
	}
	return trimmed;
}

export function AuthForm({ mode }: AuthFormProps) {
	const router = useRouter();
	const searchParams = useSearchParams();
	const callbackUrl = sanitizeCallbackUrl(searchParams.get("callbackUrl"));

	const { data: session, isPending: isSessionPending } = authClient.useSession();

	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [isSubmitting, setIsSubmitting] = useState(false);

	const isSignUp = mode === "sign-up";

	useEffect(() => {
		if (!isSessionPending && session?.user) {
			router.replace(callbackUrl);
		}
	}, [isSessionPending, session, router, callbackUrl]);

	const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setError(null);

		const trimmedEmail = email.trim();
		const trimmedName = name.trim();

		if (!trimmedEmail || !trimmedEmail.includes("@")) {
			setError("Please enter a valid email address.");
			return;
		}
		if (password.length < 8) {
			setError("Password must be at least 8 characters.");
			return;
		}
		if (isSignUp && !trimmedName) {
			setError("Please enter your name.");
			return;
		}

		setIsSubmitting(true);
		try {
			const result = isSignUp
				? await authClient.signUp.email({
						email: trimmedEmail,
						password,
						name: trimmedName,
					})
				: await authClient.signIn.email({
						email: trimmedEmail,
						password,
					});

			if (result?.error) {
				setError(
					result.error.message ||
						(isSignUp
							? "Could not create your account. Please try again."
							: "Invalid email or password."),
				);
				return;
			}

			router.push(callbackUrl);
			router.refresh();
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Something went wrong. Please try again.",
			);
		} finally {
			setIsSubmitting(false);
		}
	};

	const alternateHref = isSignUp
		? `/auth/sign-in${callbackUrl !== "/search" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`
		: `/auth/sign-up${callbackUrl !== "/search" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`;

	return (
		<main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12 sm:py-16">
			<Card className="p-2 sm:p-3">
				<CardHeader>
					<div className="mb-1 flex items-center justify-between gap-2">
						<Badge variant="secondary">Daam Account</Badge>
					</div>
					<CardTitle className="font-display text-3xl font-semibold tracking-[-0.02em]">
						{isSignUp ? "Create an account" : "Sign in"}
					</CardTitle>
					<CardDescription>
						{isSignUp
							? "Join Daam to keep your preferences synced across sessions."
							: "Sign in with your email and password to continue."}
					</CardDescription>
				</CardHeader>

				<CardContent>
					<form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
						{isSignUp && (
							<div className="flex flex-col gap-1.5">
								<label
									htmlFor="auth-name"
									className="text-xs font-semibold uppercase tracking-wider text-ink-secondary"
								>
									Name
								</label>
								<Input
									id="auth-name"
									type="text"
									value={name}
									onChange={(e) => setName(e.target.value)}
									autoComplete="name"
									placeholder="Your name"
									disabled={isSubmitting}
									required
								/>
							</div>
						)}

						<div className="flex flex-col gap-1.5">
							<label
								htmlFor="auth-email"
								className="text-xs font-semibold uppercase tracking-wider text-ink-secondary"
							>
								Email
							</label>
							<Input
								id="auth-email"
								type="email"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								autoComplete="email"
								placeholder="you@example.com"
								disabled={isSubmitting}
								required
							/>
						</div>

						<div className="flex flex-col gap-1.5">
							<label
								htmlFor="auth-password"
								className="text-xs font-semibold uppercase tracking-wider text-ink-secondary"
							>
								Password
							</label>
							<Input
								id="auth-password"
								type="password"
								value={password}
								onChange={(e) => setPassword(e.target.value)}
								autoComplete={isSignUp ? "new-password" : "current-password"}
								placeholder={isSignUp ? "At least 8 characters" : "Enter your password"}
								minLength={8}
								disabled={isSubmitting}
								required
							/>
						</div>

						{error && (
							<div
								role="alert"
								className="rounded-2xl border border-negative/30 bg-negative/10 px-4 py-2.5 text-sm text-negative"
							>
								{error}
							</div>
						)}

						<Button
							type="submit"
							size="lg"
							disabled={isSubmitting || isSessionPending}
							className="mt-1 w-full"
						>
							{isSubmitting
								? isSignUp
									? "Creating account…"
									: "Signing in…"
								: isSignUp
									? "Create account"
									: "Sign in"}
						</Button>
					</form>

					<p className="mt-6 text-center text-sm text-ink-secondary">
						{isSignUp ? "Already have an account?" : "New to Daam?"}{" "}
						<Link
							href={alternateHref}
							className="font-semibold text-ink underline-offset-4 hover:underline"
						>
							{isSignUp ? "Sign in" : "Create one"}
						</Link>
					</p>
				</CardContent>
			</Card>
		</main>
	);
}
