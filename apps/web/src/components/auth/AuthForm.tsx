"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, Puzzle, RefreshCw } from "lucide-react";
import { authClient } from "@/src/lib/auth/client";
import { EXTENSION_READY_TYPE, pingExtension } from "@/src/lib/extension";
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
import { Skeleton } from "@/src/components/ui/skeleton";

export interface AuthFormProps {
	mode: "sign-in" | "sign-up";
}

const EXTENSION_INSTALL_URL =
	process.env.NEXT_PUBLIC_EXTENSION_URL || "https://github.com/ZNAXNOR/Daam";

function sanitizeCallbackUrl(raw: string | null): string {
	if (!raw) return "/";
	const trimmed = raw.trim();
	if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
		return "/";
	}
	return trimmed;
}

function formatOAuthError(code: string | null): string | null {
	if (!code) return null;
	const normalized = code.trim().toLowerCase();
	if (!normalized) return null;
	if (normalized === "access_denied") {
		return "Google sign-in was cancelled. You can try again or use email.";
	}
	return "Google sign-in could not be completed. Please try again.";
}

function GoogleMark() {
	return (
		<svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
			<path
				fill="#4285F4"
				d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
			/>
			<path
				fill="#34A853"
				d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.11A11.99 11.99 0 0 0 12 24Z"
			/>
			<path
				fill="#FBBC05"
				d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.28A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.11Z"
			/>
			<path
				fill="#EA4335"
				d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.28 6.61l4 3.11c.95-2.85 3.6-4.96 6.72-4.96Z"
			/>
		</svg>
	);
}

export function AuthForm({ mode }: AuthFormProps) {
	const router = useRouter();
	const searchParams = useSearchParams();
	const callbackUrl = sanitizeCallbackUrl(searchParams.get("callbackUrl"));
	const oauthErrorParam = searchParams.get("error");

	const { data: session, isPending: isSessionPending } = authClient.useSession();

	const [extensionState, setExtensionState] = useState<
		"checking" | "installed" | "missing"
	>("checking");
	const [isRechecking, setIsRechecking] = useState(false);
	const [manualCheckFailed, setManualCheckFailed] = useState(false);

	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(() => formatOAuthError(oauthErrorParam));
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

	const isSignUp = mode === "sign-up";
	const isBusy = isSubmitting || isGoogleSubmitting;

	const checkExtension = useCallback(async (showSpinner = false) => {
		if (showSpinner) {
			setIsRechecking(true);
			setManualCheckFailed(false);
		}
		try {
			const res = await pingExtension(500);
			setExtensionState(res.installed ? "installed" : "missing");
			if (showSpinner && !res.installed) {
				setManualCheckFailed(true);
			}
		} finally {
			if (showSpinner) setIsRechecking(false);
		}
	}, []);

	useEffect(() => {
		void checkExtension(false);

		const onMessage = (event: MessageEvent) => {
			if (event.source !== window || event.origin !== window.location.origin) return;
			const data = event.data as Record<string, unknown> | null;
			if (
				data &&
				data.source === "daam-extension" &&
				data.type === EXTENSION_READY_TYPE
			) {
				setExtensionState("installed");
				setManualCheckFailed(false);
			}
		};

		const onFocus = () => {
			void checkExtension(false);
		};
		const onVisibilityChange = () => {
			if (document.visibilityState === "visible") {
				void checkExtension(false);
			}
		};

		window.addEventListener("message", onMessage);
		window.addEventListener("focus", onFocus);
		document.addEventListener("visibilitychange", onVisibilityChange);
		return () => {
			window.removeEventListener("message", onMessage);
			window.removeEventListener("focus", onFocus);
			document.removeEventListener("visibilitychange", onVisibilityChange);
		};
	}, [checkExtension]);

	useEffect(() => {
		const mapped = formatOAuthError(oauthErrorParam);
		if (mapped) {
			setError(mapped);
		}
	}, [oauthErrorParam]);

	useEffect(() => {
		if (!isSessionPending && session?.user) {
			router.replace(callbackUrl);
		}
	}, [isSessionPending, session, router, callbackUrl]);

	const handleGoogleSignIn = async () => {
		if (extensionState !== "installed") {
			setError("The Daam browser extension is required to sign in or create an account.");
			return;
		}
		setError(null);
		setIsGoogleSubmitting(true);
		try {
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL: callbackUrl,
				errorCallbackURL: isSignUp ? "/auth/sign-up" : "/auth/sign-in",
			});

			if (result?.error) {
				setError(
					result.error.message || "Could not sign in with Google. Please try again.",
				);
				setIsGoogleSubmitting(false);
			}
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Could not sign in with Google. Please try again.",
			);
			setIsGoogleSubmitting(false);
		}
	};

	const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (extensionState !== "installed") {
			setError("The Daam browser extension is required to sign in or create an account.");
			return;
		}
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
		? `/auth/sign-in${callbackUrl !== "/" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`
		: `/auth/sign-up${callbackUrl !== "/" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`;

	if (extensionState === "checking") {
		return (
			<main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12 sm:py-16">
				<Card className="p-6 space-y-4">
					<Skeleton className="h-6 w-28 rounded-full" />
					<Skeleton className="h-9 w-48 rounded-xl" />
					<Skeleton className="h-12 w-full rounded-full" />
					<Skeleton className="h-10 w-full rounded-full" />
					<Skeleton className="h-10 w-full rounded-full" />
				</Card>
			</main>
		);
	}

	if (extensionState === "missing") {
		return (
			<main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12 sm:py-16">
				<Card className="p-2 sm:p-3">
					<CardHeader>
						<div className="mb-1 flex items-center justify-between gap-2">
							<Badge variant="secondary" className="gap-1.5">
								<Puzzle className="size-3.5" aria-hidden="true" />
								Extension Required
							</Badge>
						</div>
						<CardTitle className="font-display text-3xl font-semibold tracking-[-0.02em]">
							Daam Extension Required
						</CardTitle>
						<CardDescription>
							To keep Daam powered by crowdsourced price verification, signing up and
							signing in require the Daam browser extension installed in this browser.
						</CardDescription>
					</CardHeader>

					<CardContent className="flex flex-col gap-3">
						<Button asChild size="lg" className="w-full">
							<a
								href={EXTENSION_INSTALL_URL}
								target="_blank"
								rel="noopener noreferrer"
							>
								<span>Install Daam Extension</span>
								<ExternalLink className="size-4" aria-hidden="true" />
							</a>
						</Button>

						<Button
							type="button"
							variant="outline"
							size="lg"
							onClick={() => void checkExtension(true)}
							disabled={isRechecking}
							className="w-full"
						>
							<RefreshCw
								className={`size-4 ${isRechecking ? "animate-spin" : ""}`}
								aria-hidden="true"
							/>
							<span>
								{isRechecking ? "Checking…" : "I installed it — Check again"}
							</span>
						</Button>

						{manualCheckFailed && (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={() => window.location.reload()}
								className="w-full"
							>
								Reload page
							</Button>
						)}

						<p className="mt-2 text-center text-xs text-ink-muted">
							Once installed, this page unlocks automatically when you return.
						</p>
					</CardContent>
				</Card>
			</main>
		);
	}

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
							: "Sign in with Google or your email and password to continue."}
					</CardDescription>
				</CardHeader>

				<CardContent>
					<Button
						type="button"
						variant="outline"
						size="lg"
						onClick={() => void handleGoogleSignIn()}
						disabled={isBusy || isSessionPending}
						className="w-full"
					>
						<GoogleMark />
						<span>{isGoogleSubmitting ? "Redirecting to Google…" : "Continue with Google"}</span>
					</Button>

					<div className="my-5 flex items-center gap-3">
						<div className="h-px flex-1 bg-hairline" />
						<span className="text-xs font-medium text-ink-muted">or continue with email</span>
						<div className="h-px flex-1 bg-hairline" />
					</div>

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
									disabled={isBusy}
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
								disabled={isBusy}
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
								disabled={isBusy}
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
							disabled={isBusy || isSessionPending}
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
