"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, LogOut, Menu, Moon, Sun, User } from "lucide-react";
import {
	SITE_CTA_LINK,
	SITE_PRIMARY_LINKS,
	SITE_SECONDARY_LINKS,
	SITE_SIGNED_IN_PRIMARY_LINKS,
} from "@/src/config/navigation";
import { authClient } from "@/src/lib/auth/client";
import { BrandLockup } from "@/src/components/BrandLockup";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/src/components/ui/sheet";

type ThemeMode = "light" | "dark";

function isPrimaryLinkActive(href: string, pathname: string, isSignedIn: boolean): boolean {
	if (href.startsWith("/#")) return false;
	if (href === "/" && isSignedIn) {
		return pathname === "/" || pathname === "/search" || pathname === "/results";
	}
	return pathname === href;
}

function AccountAvatar({ imageUrl, alt }: { imageUrl?: string | null; alt: string }) {
	const [imgFailed, setImgFailed] = useState(false);

	if (imageUrl && !imgFailed) {
		return (
			<img
				src={imageUrl}
				alt={alt}
				referrerPolicy="no-referrer"
				onError={() => setImgFailed(true)}
				className="size-5 rounded-full object-cover shrink-0 ring-1 ring-hairline"
			/>
		);
	}

	return <User className="size-3.5 shrink-0" aria-hidden="true" />;
}

export function SiteHeader() {
	const pathname = usePathname();
	const router = useRouter();
	const [mobileOpen, setMobileOpen] = useState(false);
	const [accountOpen, setAccountOpen] = useState(false);
	const [isSigningOut, setIsSigningOut] = useState(false);
	const [theme, setTheme] = useState<ThemeMode>("light");
	const [mounted, setMounted] = useState(false);
	const accountRef = useRef<HTMLDivElement>(null);

	const { data: session, isPending: isSessionPending } = authClient.useSession();
	const user = session?.user ?? null;

	useEffect(() => {
		const current =
			document.documentElement.dataset.theme === "dark" ? "dark" : "light";
		setTheme(current);
		setMounted(true);
	}, []);

	useEffect(() => {
		setAccountOpen(false);
	}, [pathname]);

	useEffect(() => {
		if (!accountOpen) return;
		const handlePointerDown = (e: PointerEvent) => {
			if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
				setAccountOpen(false);
			}
		};
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") setAccountOpen(false);
		};
		document.addEventListener("pointerdown", handlePointerDown);
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown);
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [accountOpen]);

	const toggleTheme = () => {
		const next: ThemeMode = theme === "dark" ? "light" : "dark";
		setTheme(next);
		document.documentElement.dataset.theme = next;
		try {
			localStorage.setItem("daam-theme", next);
		} catch {
			// Ignore storage errors in private/restricted contexts.
		}
	};

	const handleSignOut = async () => {
		setIsSigningOut(true);
		try {
			await authClient.signOut();
			setAccountOpen(false);
			setMobileOpen(false);
			if (pathname === "/profile" || pathname === "/data") {
				router.push("/");
			}
			router.refresh();
		} finally {
			setIsSigningOut(false);
		}
	};

	const isDark = mounted && theme === "dark";
	const isSignedIn = mounted && Boolean(user);
	const navLinks = isSignedIn ? SITE_SIGNED_IN_PRIMARY_LINKS : SITE_PRIMARY_LINKS;
	const displayName = user?.name?.trim() || user?.email?.split("@")[0] || "Account";

	return (
		<header className="sticky top-3 sm:top-4 z-50 w-full max-w-[1380px] mx-auto px-4 sm:px-6 mb-4 sm:mb-6 pointer-events-none">
			{/* Keep overflow-visible and no backdrop-filter on parent so child popovers blur page content cleanly */}
			<div className="pointer-events-auto floating-glass-header w-full rounded-[20px] px-5 sm:px-7 py-3 sm:py-3.5 flex items-center justify-between gap-4 sm:gap-6 overflow-visible">
				<div
					aria-hidden="true"
					className="floating-glass-header-bg absolute inset-0 rounded-[20px] pointer-events-none -z-10"
				/>

				<div className="flex items-center gap-4 sm:gap-5 min-w-0">
					<BrandLockup href="/" size="sm" />

					<nav aria-label="Primary" className="hidden md:flex items-center gap-2 shrink-0">
						{navLinks.map((item) => {
							const isActive = isPrimaryLinkActive(item.href, pathname, isSignedIn);
							return (
								<Link
									key={item.href}
									href={item.href}
									className={`${isActive ? "btn-dark-pill" : "btn-light-pill"} h-[34px] px-3.5 text-[12.5px] no-underline`}
								>
									{item.label}
								</Link>
							);
						})}
					</nav>
				</div>

				<div className="flex items-center gap-2.5 shrink-0">
					<button
						type="button"
						onClick={toggleTheme}
						className="btn-light-pill w-10 h-10 !p-0"
						title={isDark ? "Switch to light mode" : "Switch to dark mode"}
						aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
					>
						{isDark ? (
							<Sun className="size-[18px]" aria-hidden="true" />
						) : (
							<Moon className="size-[18px]" aria-hidden="true" />
						)}
					</button>

					{/* Desktop Auth Control */}
					<div className="hidden md:flex items-center">
						{isSessionPending ? (
							<span
								aria-hidden="true"
								className="daam-shimmer inline-block h-[36px] w-[82px] rounded-full"
							/>
						) : user ? (
							<div ref={accountRef} className="relative">
								<button
									type="button"
									onClick={() => setAccountOpen((prev) => !prev)}
									aria-haspopup="menu"
									aria-expanded={accountOpen}
									className={`btn-light-pill h-[36px] px-3.5 text-[12.5px] max-w-[180px] ${
										accountOpen ? "active-glass-box" : ""
									}`}
								>
									<AccountAvatar
										key={user.image ?? user.id}
										imageUrl={user.image}
										alt={displayName}
									/>
									<span className="truncate">{displayName}</span>
									<ChevronDown className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
								</button>

								{accountOpen && (
									<div
										role="menu"
										aria-label="Account menu"
										style={{
											background: "var(--popover-surface)",
											borderColor: "var(--border-strong)",
										}}
										className="dropdown-popover absolute right-0 top-[44px] w-[240px] rounded-[20px] liquid-glass-strong p-2 z-50 border"
									>
										<div className="px-3 py-2 border-b hairline-border">
											<p className="text-[11px] font-semibold uppercase tracking-wider ink-muted">
												Signed in as
											</p>
											<p className="text-[13px] font-medium ink-primary truncate mt-0.5">
												{user.email}
											</p>
										</div>
										<div className="mt-1.5 flex flex-col gap-0.5">
											<Link
												href="/profile"
												role="menuitem"
												onClick={() => setAccountOpen(false)}
												className="w-full h-[36px] px-3 rounded-full flex items-center gap-2 text-[12.5px] font-medium ink-primary hover:bg-black/5 dark:hover:bg-white/10 transition no-underline"
											>
												<User className="size-3.5 shrink-0" aria-hidden="true" />
												<span>Profile</span>
											</Link>
											<button
												type="button"
												role="menuitem"
												onClick={() => void handleSignOut()}
												disabled={isSigningOut}
												className="w-full h-[36px] px-3 rounded-full flex items-center gap-2 text-[12.5px] font-medium ink-primary hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
											>
												<LogOut className="size-3.5 shrink-0" aria-hidden="true" />
												<span>{isSigningOut ? "Signing out…" : "Sign out"}</span>
											</button>
										</div>
									</div>
								)}
							</div>
						) : (
							<Link
								href="/auth/sign-in"
								className="btn-light-pill h-[36px] px-4 text-[12.5px] no-underline"
							>
								Sign in
							</Link>
						)}
					</div>

					<a
						href={SITE_CTA_LINK.href}
						target="_blank"
						rel="noopener noreferrer"
						className="hidden md:inline-flex btn-dark-pill h-[36px] px-4 text-[12.5px] no-underline"
					>
						{SITE_CTA_LINK.label}
					</a>

					<div className="flex items-center md:hidden">
						<Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
							<SheetTrigger asChild>
								<button
									type="button"
									className="btn-light-pill w-10 h-10 !p-0"
									aria-label="Open navigation menu"
								>
									<Menu className="size-[18px]" aria-hidden="true" />
								</button>
							</SheetTrigger>
							<SheetContent className="liquid-glass-strong border-l border-hairline">
								<SheetHeader>
									<SheetTitle className="sr-only">Daam</SheetTitle>
									<BrandLockup
										href="/"
										onClick={() => setMobileOpen(false)}
										size="sm"
									/>
									<SheetDescription className="sr-only">
										Primary navigation menu
									</SheetDescription>
								</SheetHeader>

								<nav aria-label="Mobile navigation" className="mt-4 flex flex-col gap-2">
									{navLinks.map((item) => {
										const isActive = isPrimaryLinkActive(item.href, pathname, isSignedIn);
										return (
											<Link
												key={item.href}
												href={item.href}
												onClick={() => setMobileOpen(false)}
												className={`rounded-full px-4 py-2.5 text-sm font-medium transition no-underline ${
													isActive
														? "btn-dark-pill justify-start"
														: "text-ink hover:bg-surface-subtle"
												}`}
											>
												{item.label}
											</Link>
										);
									})}

									<button
										type="button"
										onClick={toggleTheme}
										className="btn-light-pill mt-2 h-10 px-4 text-sm justify-between"
									>
										<span>{isDark ? "Light mode" : "Dark mode"}</span>
										{isDark ? (
											<Sun className="size-4" aria-hidden="true" />
										) : (
											<Moon className="size-4" aria-hidden="true" />
										)}
									</button>

									{isSessionPending ? (
										<div className="daam-shimmer mt-1 h-10 w-full rounded-full" />
									) : user ? (
										<div className="mt-2 rounded-2xl border border-hairline bg-surface-subtle/60 p-3 flex flex-col gap-2">
											<div className="flex items-center gap-2.5 px-1">
												<AccountAvatar
													key={user.image ?? user.id}
													imageUrl={user.image}
													alt={displayName}
												/>
												<div className="min-w-0">
													<p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
														Signed in as
													</p>
													<p className="text-xs font-medium text-ink truncate mt-0.5">
														{user.email}
													</p>
												</div>
											</div>
											<Link
												href="/profile"
												onClick={() => setMobileOpen(false)}
												className="btn-light-pill h-9 px-3.5 text-xs justify-center no-underline"
											>
												<User className="size-3.5" aria-hidden="true" />
												<span>Profile</span>
											</Link>
											<button
												type="button"
												onClick={() => void handleSignOut()}
												disabled={isSigningOut}
												className="btn-light-pill h-9 px-3.5 text-xs justify-center"
											>
												<LogOut className="size-3.5" aria-hidden="true" />
												<span>{isSigningOut ? "Signing out…" : "Sign out"}</span>
											</button>
										</div>
									) : (
										<Link
											href="/auth/sign-in"
											onClick={() => setMobileOpen(false)}
											className="btn-light-pill mt-1 h-10 px-4 text-sm no-underline"
										>
											Sign in
										</Link>
									)}

									<a
										href={SITE_CTA_LINK.href}
										target="_blank"
										rel="noopener noreferrer"
										onClick={() => setMobileOpen(false)}
										className="btn-dark-pill mt-1 h-10 px-4 text-sm no-underline"
									>
										{SITE_CTA_LINK.label}
									</a>

									<div className="my-2 border-t border-hairline" />

									<div className="flex flex-col gap-1">
										{SITE_SECONDARY_LINKS.map((item) => (
											<Link
												key={item.href}
												href={item.href}
												onClick={() => setMobileOpen(false)}
												className="rounded-full px-4 py-2 text-sm text-ink-secondary transition hover:bg-surface-subtle hover:text-ink no-underline"
											>
												{item.label}
											</Link>
										))}
									</div>
								</nav>
							</SheetContent>
						</Sheet>
					</div>
				</div>
			</div>
		</header>
	);
}
