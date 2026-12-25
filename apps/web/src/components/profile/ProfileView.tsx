"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
	ArrowLeft,
	CheckCircle2,
	KeyRound,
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
import { Input } from "@/src/components/ui/input";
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
				className="size-16 rounded-full object-cover shrink-0 shadow-md ring-[3px] ring-white dark:ring-[#16171b]"
			/>
		);
	}

	return (
		<div className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#0c0d10] text-lg font-semibold tracking-wide text-white shadow-md ring-[3px] ring-white dark:bg-[#272a34] dark:ring-[#16171b]">
			{getInitials(name, email)}
		</div>
	);
}

export function ProfileView({ initialUser, currentSessionId }: ProfileViewProps) {
	const router = useRouter();
	const { refetch: refetchSession } = authClient.useSession();

	const [user, setUser] = useState<ProfileInitialUser>(initialUser);
	const [isEditingName, setIsEditingName] = useState(false);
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

	const handleToggleEdit = () => {
		setProfileMessage(null);
		setNameInput(user.name);
		setIsEditingName((prev) => !prev);
	};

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
			setIsEditingName(false);
			setProfileMessage({ type: "success", text: "Display name updated." });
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
		<main className="mx-auto w-full max-w-[1380px] flex-1 px-5 sm:px-8 pt-2 pb-16">
			<div className="mb-5 flex flex-wrap items-center justify-between gap-4">
				<Link
					href="/"
					className="btn-light-pill h-[38px] px-4 text-[13px] font-medium no-underline"
				>
					<ArrowLeft className="size-4" aria-hidden="true" />
					<span>Back to Search</span>
				</Link>
			</div>

			<div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
				{/* Left 4 Columns: Identity Pass + Connected Sign-in Methods + Extension Status */}
				<div className="lg:col-span-4 space-y-6">
					{/* 1. Identity Pass Card */}
					<section className="liquid-glass rounded-[28px] p-6 relative overflow-hidden">
						<div className="h-20 -mx-6 -mt-6 mb-4 px-6 pt-4 flex items-start justify-between bg-gradient-to-br from-[#0c0d10] to-[#2a2d37] dark:from-[#16181f] dark:to-[#262934]">
							<span className="inline-flex items-center gap-1.5 bg-white/15 text-white text-[10.5px] font-semibold tracking-wider px-3 py-1 rounded-full border border-white/20">
								<span className="size-1.5 rounded-full bg-[#4ade80]" />
								DAAM ACCOUNT
							</span>
							<button
								type="button"
								onClick={handleToggleEdit}
								className="bg-white text-[#0c0d10] rounded-full px-3.5 py-1 text-[11.5px] font-semibold transition hover:opacity-90 cursor-pointer"
							>
								{isEditingName ? "Close" : "Edit Profile"}
							</button>
						</div>

						<div className="flex items-end justify-start -mt-11 mb-3 px-1">
							<ProfileAvatar
								key={user.image ?? user.id}
								imageUrl={user.image}
								name={user.name}
								email={user.email}
							/>
						</div>

						<div className="px-1">
							<h1 className="text-[20px] font-bold ink-primary leading-tight truncate">
								{user.name || "Daam Member"}
							</h1>
							<p className="text-[13px] font-medium ink-secondary mt-0.5 truncate">
								{user.email}
							</p>
							<div className="mt-2.5 flex flex-wrap items-center gap-2">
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
									<span className="text-xs ink-muted">
										Joined {formatDate(user.createdAt)}
									</span>
								)}
							</div>
						</div>

						{profileMessage && !isEditingName && (
							<p
								role={profileMessage.type === "error" ? "alert" : "status"}
								className={`mt-3 px-1 text-xs font-medium ${
									profileMessage.type === "error" ? "text-negative" : "text-positive"
								}`}
							>
								{profileMessage.text}
							</p>
						)}

						{isEditingName && (
							<form
								onSubmit={handleProfileSave}
								className="pt-4 mt-4 border-t hairline-border space-y-3"
								noValidate
							>
								<div>
									<label
										htmlFor="profile-name"
										className="block text-[11.5px] font-medium ink-secondary mb-1.5"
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

								{profileMessage && (
									<p
										role={profileMessage.type === "error" ? "alert" : "status"}
										className={`text-xs font-medium ${
											profileMessage.type === "error"
												? "text-negative"
												: "text-positive"
										}`}
									>
										{profileMessage.text}
									</p>
								)}

								<div className="flex items-center justify-end gap-2 pt-1">
									<button
										type="button"
										onClick={handleToggleEdit}
										className="btn-light-pill h-[34px] px-4 text-[12px]"
									>
										Cancel
									</button>
									<button
										type="submit"
										disabled={isSavingProfile}
										className="btn-dark-pill h-[34px] px-4 text-[12px] disabled:opacity-50"
									>
										{isSavingProfile ? "Saving…" : "Save"}
									</button>
								</div>
							</form>
						)}

						{/* 3-Column Stats Row */}
						<div className="grid grid-cols-3 gap-2 pt-4 mt-4 border-t hairline-border text-center">
							<div className="subtle-glass rounded-[16px] py-2.5 px-2">
								<div className="text-[17px] font-bold ink-primary">
									{sessionsLoading ? "—" : sessions.length}
								</div>
								<div className="text-[11px] font-medium ink-secondary">Sessions</div>
							</div>
							<div className="subtle-glass rounded-[16px] py-2.5 px-2">
								<div className="text-[17px] font-bold ink-primary">
									{accountsLoading ? "—" : accounts.length}
								</div>
								<div className="text-[11px] font-medium ink-secondary">Methods</div>
							</div>
							<div className="subtle-glass rounded-[16px] py-2.5 px-2">
								<div className="text-[17px] font-bold ink-primary">
									{extensionStatus === null
										? "—"
										: extensionStatus.installed
											? "On"
											: "Off"}
								</div>
								<div className="text-[11px] font-medium ink-secondary">Extension</div>
							</div>
						</div>
					</section>

					{/* 2. Connected Sign-in Methods */}
					<section className="liquid-glass rounded-[28px] p-6">
						<div className="flex items-center justify-between pb-4 mb-4 border-b hairline-border">
							<div>
								<h2 className="text-[16px] font-semibold ink-primary">
									Sign-in Methods
								</h2>
								<p className="text-[12.5px] ink-secondary font-normal mt-0.5">
									Providers linked to your Neon Auth account.
								</p>
							</div>
						</div>

						{accountsLoading ? (
							<div className="space-y-2">
								<Skeleton className="h-10 w-full rounded-2xl" />
								<Skeleton className="h-10 w-full rounded-2xl" />
							</div>
						) : accountsError ? (
							<div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-negative/30 bg-negative/10 px-3.5 py-2.5 text-xs text-negative">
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
						) : accounts.length === 0 ? (
							<p className="text-xs ink-secondary">No sign-in methods found.</p>
						) : (
							<div className="flex flex-wrap gap-2">
								{accounts.map((acc) => (
									<Badge key={acc.id} variant="outline" className="px-3 py-1">
										{formatProviderLabel(acc.providerId)}
									</Badge>
								))}
							</div>
						)}

						<div className="pt-4 mt-5 border-t hairline-border">
							<Button
								type="button"
								variant="outline"
								onClick={() => void handleSignOut()}
								disabled={isSigningOut}
								className="w-full"
							>
								<LogOut className="size-4" aria-hidden="true" />
								<span>{isSigningOut ? "Signing out…" : "Sign out"}</span>
							</Button>
						</div>
					</section>

					{/* 3. Browser Extension Status */}
					<section className="liquid-glass rounded-[28px] p-6">
						<div className="flex items-start justify-between gap-3">
							<div className="flex items-center gap-2.5">
								<Puzzle className="size-4 shrink-0 ink-secondary" aria-hidden="true" />
								<div>
									<h2 className="text-[16px] font-semibold ink-primary">
										Browser Extension
									</h2>
									<p className="text-[12.5px] ink-secondary mt-0.5">
										{extensionStatus === null
											? "Checking browser status…"
											: extensionStatus.installed
												? `Active${extensionStatus.version ? ` (v${extensionStatus.version})` : ""}`
												: "Not detected in this browser"}
									</p>
								</div>
							</div>

							{extensionStatus?.installed && (
								<Badge
									variant="outline"
									className="gap-1 shrink-0 border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15"
								>
									<CheckCircle2 className="size-3" aria-hidden="true" />
									Installed
								</Badge>
							)}
						</div>

						<div className="mt-4 flex flex-wrap gap-2">
							<Button asChild variant="outline" size="sm">
								<Link href="/">Search</Link>
							</Button>
							<Button asChild variant="outline" size="sm">
								<Link href="/data">Open Data</Link>
							</Button>
							{!extensionStatus?.installed && (
								<Button asChild variant="ghost" size="sm">
									<Link href="/welcome">Setup Guide</Link>
								</Button>
							)}
						</div>
					</section>
				</div>

				{/* Right 8 Columns: Active Devices + Password & Security */}
				<div className="lg:col-span-8 space-y-6">
					{/* 1. Active Devices */}
					<section className="liquid-glass rounded-[28px] p-6">
						<div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b hairline-border">
							<div>
								<div className="flex flex-wrap items-center gap-2.5">
									<ShieldCheck
										className="size-5 shrink-0 ink-secondary"
										aria-hidden="true"
									/>
									<h2 className="text-[18px] font-bold ink-primary">Active Devices</h2>
									{!sessionsLoading && !sessionsError && (
										<span className="subtle-glass ink-primary px-3 py-0.5 rounded-full text-[11.5px] font-medium">
											{sessions.length} active
										</span>
									)}
								</div>
								<p className="text-[13px] ink-secondary font-normal mt-0.5">
									Manage browsers currently signed in to your Daam account.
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
									<button
										type="button"
										onClick={() => void handleRevokeOtherSessions()}
										disabled={isRevokingOthers}
										className="btn-dark-pill h-[36px] px-4 text-[12px] disabled:opacity-50"
									>
										{isRevokingOthers ? "Signing out…" : "Sign out other devices"}
									</button>
								)}
							</div>
						</div>

						{sessionsLoading ? (
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
								<Skeleton className="h-24 w-full rounded-[22px]" />
								<Skeleton className="h-24 w-full rounded-[22px]" />
							</div>
						) : sessionsError ? (
							<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">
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
							<p className="text-sm ink-secondary">No active sessions found.</p>
						) : (
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
								{sessions.map((item) => {
									const isCurrent = item.id === currentSessionId;
									return (
										<div
											key={item.id}
											className="subtle-glass rounded-[22px] p-4 flex flex-col justify-between gap-3"
										>
											<div className="flex items-start justify-between gap-2">
												<div className="flex items-center gap-2.5 min-w-0">
													<Laptop
														className="size-4 shrink-0 ink-secondary"
														aria-hidden="true"
													/>
													<span className="text-sm font-semibold ink-primary truncate">
														{formatUserAgent(item.userAgent)}
													</span>
												</div>
												{isCurrent && (
													<Badge
														variant="outline"
														className="shrink-0 border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15"
													>
														Current device
													</Badge>
												)}
											</div>

											<div className="flex items-center justify-between gap-2">
												<span className="text-xs ink-muted">
													Expires {formatDate(item.expiresAt)}
												</span>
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
											</div>
										</div>
									);
								})}
							</div>
						)}
					</section>

					{/* 2. Password & Security */}
					<section className="liquid-glass rounded-[28px] p-6">
						<div className="flex items-center gap-2.5 pb-4 mb-4 border-b hairline-border">
							<KeyRound className="size-4 shrink-0 ink-secondary" aria-hidden="true" />
							<div>
								<h2 className="text-[17px] font-bold ink-primary">
									Password &amp; Security
								</h2>
								<p className="text-[13px] ink-secondary font-normal mt-0.5">
									Update your email-and-password credentials.
								</p>
							</div>
						</div>

						{accountsLoading ? (
							<div className="space-y-3">
								<Skeleton className="h-10 w-full rounded-full" />
								<Skeleton className="h-10 w-40 rounded-full" />
							</div>
						) : accountsError ? (
							<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">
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
							<form onSubmit={handlePasswordChange} className="space-y-4" noValidate>
								<p className="text-xs ink-secondary">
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
							<p className="text-sm ink-secondary">
								Password management is handled through Google Sign-In.
							</p>
						)}
					</section>
				</div>
			</div>
		</main>
	);
}
