"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
	CheckCircle2,
	Laptop,
	LogOut,
	Puzzle,
	RefreshCw,
	ShieldCheck,
} from "lucide-react";
import { authClient } from "@/src/lib/auth/client";
import {
	detectDaamExtension,
	type ExtensionHandshakeResult,
} from "@/src/lib/extension";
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
import { Separator } from "@/src/components/ui/separator";
import { Skeleton } from "@/src/components/ui/skeleton";

export interface ProfileInitialUser {
	id: string;
	name: string;
	email: string;
	image: string | null;
	emailVerified: boolean;
	createdAt: string | null;
}

export interface ProfileViewProps {
	initialUser: ProfileInitialUser;
	currentSessionId: string;
}

interface AccountRecord {
	id: string;
	providerId: string;
}

interface SessionRecord {
	id: string;
	token: string;
	userAgent?: string | null;
	expiresAt?: string | Date | null;
	updatedAt?: string | Date | null;
}

function getInitials(name: string, email: string): string {
	const source = (name || email || "DA").trim();
	const parts = source.split(/\s+/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
	}
	return source.slice(0, 2).toUpperCase();
}

function formatDate(isoOrDate: string | Date | null | undefined): string {
	if (!isoOrDate) return "—";
	const ms =
		isoOrDate instanceof Date ? isoOrDate.getTime() : Date.parse(String(isoOrDate));
	if (!Number.isFinite(ms)) return "—";
	return new Date(ms).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}

function formatUserAgent(ua?: string | null): string {
	if (!ua || !ua.trim()) return "Unknown device";

	let browser = "Browser";
	if (/Edg\//i.test(ua)) browser = "Edge";
	else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = "Opera";
	else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
	else if (/Firefox\//i.test(ua)) browser = "Firefox";
	else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";

	let os = "";
	if (/Windows/i.test(ua)) os = "Windows";
	else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
	else if (/Android/i.test(ua)) os = "Android";
	else if (/iPhone|iPad|iOS/i.test(ua)) os = "iOS";
	else if (/Linux/i.test(ua)) os = "Linux";

	return os ? `${browser} · ${os}` : browser;
}

function formatProviderLabel(providerId: string): string {
	const key = providerId.toLowerCase();
	if (key === "google") return "Google";
	if (key === "credential") return "Email & Password";
	return providerId;
}

function ProfileAvatar({
	imageUrl,
	name,
	email,
}: {
	imageUrl: string | null;
	name: string;
	email: string;
}) {
	const [imgFailed, setImgFailed] = useState(false);

	if (imageUrl && !imgFailed) {
		return (
			<img
				src={imageUrl}
				alt={name || email}
				referrerPolicy="no-referrer"
				onError={() => setImgFailed(true)}
				className="size-16 rounded-full object-cover shrink-0 ring-1 ring-hairline-strong"
			/>
		);
	}

	return (
		<div className="flex size-16 shrink-0 items-center justify-center rounded-full border border-hairline-strong bg-surface-subtle text-lg font-semibold tracking-wide text-ink">
			{getInitials(name, email)}
		</div>
	);
}

export function ProfileView({ initialUser, currentSessionId }: ProfileViewProps) {
	const router = useRouter();
	const { refetch: refetchSession } = authClient.useSession();

	const [user, setUser] = useState<ProfileInitialUser>(initialUser);
	const [nameInput, setNameInput] = useState(initialUser.name);
	const [isSavingProfile, setIsSavingProfile] = useState(false);
	const [profileMessage, setProfileMessage] = useState<{
		type: "success" | "error";
		text: string;
	} | null>(null);

	const [accounts, setAccounts] = useState<AccountRecord[]>([]);
	const [accountsLoading, setAccountsLoading] = useState(true);
	const [accountsError, setAccountsError] = useState<string | null>(null);

	const [sessions, setSessions] = useState<SessionRecord[]>([]);
	const [sessionsLoading, setSessionsLoading] = useState(true);
	const [sessionsError, setSessionsError] = useState<string | null>(null);
	const [revokingId, setRevokingId] = useState<string | null>(null);
	const [isRevokingOthers, setIsRevokingOthers] = useState(false);

	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [isChangingPassword, setIsChangingPassword] = useState(false);
	const [passwordMessage, setPasswordMessage] = useState<{
		type: "success" | "error";
		text: string;
	} | null>(null);

	const [isSigningOut, setIsSigningOut] = useState(false);
	const [extensionStatus, setExtensionStatus] =
		useState<ExtensionHandshakeResult | null>(null);

	const loadAccounts = useCallback(async () => {
		setAccountsLoading(true);
		setAccountsError(null);
		try {
			const res = await authClient.listAccounts();
			if (res?.error) {
				setAccountsError(
					res.error.message || "Could not load connected sign-in methods.",
				);
				return;
			}
			const list = Array.isArray(res?.data) ? (res.data as AccountRecord[]) : [];
			setAccounts(list);
		} catch (err) {
			setAccountsError(
				err instanceof Error
					? err.message
					: "Could not load connected sign-in methods.",
			);
		} finally {
			setAccountsLoading(false);
		}
	}, []);

	const loadSessions = useCallback(async () => {
		setSessionsLoading(true);
		setSessionsError(null);
		try {
			const res = await authClient.listSessions();
			if (res?.error) {
				setSessionsError(res.error.message || "Could not load active sessions.");
				return;
			}
			const list = Array.isArray(res?.data) ? (res.data as SessionRecord[]) : [];
			setSessions(list);
		} catch (err) {
			setSessionsError(
				err instanceof Error ? err.message : "Could not load active sessions.",
			);
		} finally {
			setSessionsLoading(false);
		}
	}, []);

	useEffect(() => {
		void loadAccounts();
		void loadSessions();
		void detectDaamExtension().then(setExtensionStatus);
	}, [loadAccounts, loadSessions]);

	const handleProfileSave = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setProfileMessage(null);
		const trimmed = nameInput.trim();
		if (!trimmed) {
			setProfileMessage({ type: "error", text: "Display name cannot be empty." });
			return;
		}

		setIsSavingProfile(true);
		try {
			const res = await authClient.updateUser({ name: trimmed });
			if (res?.error) {
				setProfileMessage({
					type: "error",
					text: res.error.message || "Could not update your profile.",
				});
				return;
			}

			setUser((prev) => ({ ...prev, name: trimmed }));
			setProfileMessage({ type: "success", text: "Profile updated." });
			await refetchSession();
			router.refresh();
		} catch (err) {
			setProfileMessage({
				type: "error",
				text: err instanceof Error ? err.message : "Could not update your profile.",
			});
		} finally {
			setIsSavingProfile(false);
		}
	};

	const handlePasswordChange = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setPasswordMessage(null);

		if (!currentPassword) {
			setPasswordMessage({
				type: "error",
				text: "Please enter your current password.",
			});
			return;
		}
		if (newPassword.length < 8) {
			setPasswordMessage({
				type: "error",
				text: "New password must be at least 8 characters.",
			});
			return;
		}
		if (newPassword !== confirmPassword) {
			setPasswordMessage({
				type: "error",
				text: "New passwords do not match.",
			});
			return;
		}

		setIsChangingPassword(true);
		try {
			const res = await authClient.changePassword({
				currentPassword,
				newPassword,
				revokeOtherSessions: true,
			});

			if (res?.error) {
				setPasswordMessage({
					type: "error",
					text: res.error.message || "Could not change password.",
				});
				return;
			}

			setCurrentPassword("");
			setNewPassword("");
			setConfirmPassword("");
			setPasswordMessage({
				type: "success",
				text: "Password updated. Other active devices have been signed out.",
			});
			void loadSessions();
		} catch (err) {
			setPasswordMessage({
				type: "error",
				text: err instanceof Error ? err.message : "Could not change password.",
			});
		} finally {
			setIsChangingPassword(false);
		}
	};

	const handleRevokeSession = async (session: SessionRecord) => {
		setRevokingId(session.id);
		setSessionsError(null);
		try {
			const res = await authClient.revokeSession({ token: session.token });
			if (res?.error) {
				setSessionsError(res.error.message || "Could not revoke session.");
				return;
			}
			setSessions((prev) => prev.filter((item) => item.id !== session.id));
		} catch (err) {
			setSessionsError(
				err instanceof Error ? err.message : "Could not revoke session.",
			);
		} finally {
			setRevokingId(null);
		}
	};

	const handleRevokeOtherSessions = async () => {
		setIsRevokingOthers(true);
		setSessionsError(null);
		try {
			const res = await authClient.revokeOtherSessions();
			if (res?.error) {
				setSessionsError(
					res.error.message || "Could not sign out other devices.",
				);
				return;
			}
			await loadSessions();
		} catch (err) {
			setSessionsError(
				err instanceof Error ? err.message : "Could not sign out other devices.",
			);
		} finally {
			setIsRevokingOthers(false);
		}
	};

	const handleSignOut = async () => {
		setIsSigningOut(true);
		try {
			await authClient.signOut();
			router.push("/");
			router.refresh();
		} finally {
			setIsSigningOut(false);
		}
	};

	const hasCredentialAccount =
		!accountsLoading &&
		!accountsError &&
		accounts.some((acc) => acc.providerId === "credential");
	const otherSessionsCount = sessions.filter((s) => s.id !== currentSessionId).length;

	return (
		<main className="mx-auto w-full max-w-4xl flex-1 px-6 py-8 sm:px-10 sm:py-12">
			<div className="mb-8 flex flex-wrap items-end justify-between gap-4">
				<div>
					<h1 className="font-display text-4xl font-semibold tracking-[-0.025em] text-ink">
						Account &amp; Security
					</h1>
					<p className="mt-1.5 text-sm text-ink-secondary">
						Manage your Daam profile, connected sign-in methods, and active sessions.
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					onClick={() => void handleSignOut()}
					disabled={isSigningOut}
				>
					<LogOut className="size-4" aria-hidden="true" />
					<span>{isSigningOut ? "Signing out…" : "Sign out"}</span>
				</Button>
			</div>

			<div className="flex flex-col gap-6">
				{/* 1. Account Overview */}
				<Card>
					<CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
						<div className="flex items-center gap-4 min-w-0">
							<ProfileAvatar
								key={user.image ?? user.id}
								imageUrl={user.image}
								name={user.name}
								email={user.email}
							/>
							<div className="min-w-0">
								<CardTitle className="text-xl truncate">
									{user.name || "Daam Member"}
								</CardTitle>
								<CardDescription className="truncate">{user.email}</CardDescription>
								<div className="mt-2 flex flex-wrap items-center gap-2">
									<Badge
										variant={user.emailVerified ? "outline" : "secondary"}
										className={
											user.emailVerified
												? "border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15"
												: undefined
										}
									>
										{user.emailVerified ? "Verified" : "Unverified"}
									</Badge>
									{user.createdAt && (
										<span className="text-xs text-ink-muted">
											Member since {formatDate(user.createdAt)}
										</span>
									)}
								</div>
							</div>
						</div>

						<div className="flex flex-wrap items-center gap-1.5">
							{accountsLoading ? (
								<Skeleton className="h-6 w-24 rounded-full" />
							) : accountsError ? null : (
								accounts.map((acc) => (
									<Badge key={acc.id} variant="outline">
										{formatProviderLabel(acc.providerId)}
									</Badge>
								))
							)}
						</div>
					</CardHeader>
				</Card>

				{/* 2. Edit Profile */}
				<Card>
					<CardHeader>
						<CardTitle className="text-lg">Profile Details</CardTitle>
						<CardDescription>
							Update the display name shown in your Daam header.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<form
							onSubmit={handleProfileSave}
							className="flex flex-col gap-4 sm:flex-row sm:items-end"
							noValidate
						>
							<div className="flex flex-1 flex-col gap-1.5">
								<label
									htmlFor="profile-name"
									className="text-xs font-semibold uppercase tracking-wider text-ink-secondary"
								>
									Display Name
								</label>
								<Input
									id="profile-name"
									type="text"
									value={nameInput}
									onChange={(e) => setNameInput(e.target.value)}
									placeholder="Your name"
									disabled={isSavingProfile}
									required
								/>
							</div>
							<Button type="submit" disabled={isSavingProfile}>
								{isSavingProfile ? "Saving…" : "Save name"}
							</Button>
						</form>

						{profileMessage && (
							<p
								role={profileMessage.type === "error" ? "alert" : "status"}
								className={`mt-3 text-sm ${
									profileMessage.type === "error" ? "text-negative" : "text-positive"
								}`}
							>
								{profileMessage.text}
							</p>
						)}
					</CardContent>
				</Card>

				{/* 3. Security & Active Sessions */}
				<Card>
					<CardHeader>
						<div className="flex items-center gap-2">
							<ShieldCheck className="size-5 text-ink-secondary" aria-hidden="true" />
							<CardTitle className="text-lg">Security &amp; Active Sessions</CardTitle>
						</div>
						<CardDescription>
							Review your sign-in credentials and devices currently signed in.
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-6">
						{/* Password Section */}
						<div>
							<h2 className="text-sm font-semibold text-ink">Password</h2>
							{accountsLoading ? (
								<div className="mt-3 space-y-2.5">
									<Skeleton className="h-10 w-full rounded-full" />
									<Skeleton className="h-10 w-full rounded-full" />
								</div>
							) : accountsError ? (
								<div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">
									<span>{accountsError}</span>
									<Button
										type="button"
										size="sm"
										variant="outline"
										onClick={() => void loadAccounts()}
									>
										Retry
									</Button>
								</div>
							) : hasCredentialAccount ? (
								<form
									onSubmit={handlePasswordChange}
									className="mt-3 flex flex-col gap-3.5"
									noValidate
								>
									<p className="text-xs text-ink-secondary">
										Other active devices will be signed out when you change your password.
									</p>
									<div className="grid gap-3 sm:grid-cols-3">
										<Input
											type="password"
											value={currentPassword}
											onChange={(e) => setCurrentPassword(e.target.value)}
											placeholder="Current password"
											autoComplete="current-password"
											disabled={isChangingPassword}
											required
										/>
										<Input
											type="password"
											value={newPassword}
											onChange={(e) => setNewPassword(e.target.value)}
											placeholder="New password (8+ chars)"
											autoComplete="new-password"
											minLength={8}
											disabled={isChangingPassword}
											required
										/>
										<Input
											type="password"
											value={confirmPassword}
											onChange={(e) => setConfirmPassword(e.target.value)}
											placeholder="Confirm new password"
											autoComplete="new-password"
											minLength={8}
											disabled={isChangingPassword}
											required
										/>
									</div>
									<div className="flex flex-wrap items-center gap-3">
										<Button type="submit" disabled={isChangingPassword}>
											{isChangingPassword ? "Updating…" : "Update password"}
										</Button>
										{passwordMessage && (
											<span
												role={passwordMessage.type === "error" ? "alert" : "status"}
												className={`text-sm ${
													passwordMessage.type === "error"
														? "text-negative"
														: "text-positive"
												}`}
											>
												{passwordMessage.text}
											</span>
										)}
									</div>
								</form>
							) : (
								<p className="mt-2 text-sm text-ink-secondary">
									Password management is handled through Google Sign-In.
								</p>
							)}
						</div>

						<Separator />

						{/* Active Sessions */}
						<div>
							<div className="flex flex-wrap items-center justify-between gap-3">
								<div>
									<h2 className="text-sm font-semibold text-ink">Active Sessions</h2>
									<p className="text-xs text-ink-secondary">
										Devices with an active session for this account.
									</p>
								</div>
								<div className="flex items-center gap-2">
									<Button
										type="button"
										size="sm"
										variant="ghost"
										onClick={() => void loadSessions()}
										disabled={sessionsLoading}
									>
										<RefreshCw className="size-3.5" aria-hidden="true" />
										<span>Refresh</span>
									</Button>
									{otherSessionsCount > 0 && (
										<Button
											type="button"
											size="sm"
											variant="outline"
											onClick={() => void handleRevokeOtherSessions()}
											disabled={isRevokingOthers}
										>
											{isRevokingOthers ? "Signing out…" : "Sign out other devices"}
										</Button>
									)}
								</div>
							</div>

							{sessionsLoading ? (
								<div className="mt-3 space-y-2.5">
									<Skeleton className="h-14 w-full rounded-2xl" />
									<Skeleton className="h-14 w-full rounded-2xl" />
								</div>
							) : sessionsError ? (
								<div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">
									<span>{sessionsError}</span>
									<Button
										type="button"
										size="sm"
										variant="outline"
										onClick={() => void loadSessions()}
									>
										Retry
									</Button>
								</div>
							) : sessions.length === 0 ? (
								<p className="mt-3 text-sm text-ink-secondary">
									No active sessions found.
								</p>
							) : (
								<ul className="mt-3 flex flex-col gap-2.5">
									{sessions.map((item) => {
										const isCurrent = item.id === currentSessionId;
										return (
											<li
												key={item.id}
												className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline bg-surface-subtle/60 px-4 py-3"
											>
												<div className="flex items-center gap-3 min-w-0">
													<Laptop
														className="size-4 shrink-0 text-ink-secondary"
														aria-hidden="true"
													/>
													<div className="min-w-0">
														<div className="flex flex-wrap items-center gap-2">
															<span className="text-sm font-medium text-ink truncate">
																{formatUserAgent(item.userAgent)}
															</span>
															{isCurrent && (
																<Badge
																	variant="outline"
																	className="border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15"
																>
																	Current device
																</Badge>
															)}
														</div>
														<p className="text-xs text-ink-muted">
															Expires {formatDate(item.expiresAt)}
														</p>
													</div>
												</div>

												{!isCurrent && (
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={() => void handleRevokeSession(item)}
														disabled={revokingId === item.id}
													>
														{revokingId === item.id ? "Revoking…" : "Revoke"}
													</Button>
												)}
											</li>
										);
									})}
								</ul>
							)}
						</div>
					</CardContent>
				</Card>

				{/* 4. Extension Status */}
				<Card>
					<CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
						<div className="flex items-center gap-3">
							<Puzzle className="size-5 shrink-0 text-ink-secondary" aria-hidden="true" />
							<div>
								<CardTitle className="text-lg">Browser Extension</CardTitle>
								<CardDescription>
									{extensionStatus === null
										? "Checking browser extension status…"
										: extensionStatus.installed
											? `Daam extension detected${extensionStatus.version ? ` (v${extensionStatus.version})` : ""}.`
											: "Daam extension not detected in this browser."}
								</CardDescription>
							</div>
						</div>

						{extensionStatus?.installed && (
							<Badge
								variant="outline"
								className="gap-1.5 self-start sm:self-center border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15"
							>
								<CheckCircle2 className="size-3.5" aria-hidden="true" />
								Installed
							</Badge>
						)}
					</CardHeader>
					<CardContent className="flex flex-wrap gap-2.5">
						<Button asChild variant="outline" size="sm">
							<Link href="/search">Search products</Link>
						</Button>
						<Button asChild variant="outline" size="sm">
							<Link href="/data">Open data</Link>
						</Button>
						{!extensionStatus?.installed && (
							<Button asChild variant="ghost" size="sm">
								<Link href="/welcome">Extension setup guide</Link>
							</Button>
						)}
					</CardContent>
				</Card>
			</div>
		</main>
	);
}
