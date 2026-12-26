"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
	Check,
	ChevronDown,
	LocateFixed,
	LogOut,
	MapPin,
	Menu,
	Moon,
	Search,
	ShoppingBag,
	Sun,
	User,
	X,
} from "lucide-react";
import type { ShoppingCategory } from "@/lib/api";
import {
	SITE_PRIMARY_LINKS,
	SITE_SECONDARY_LINKS,
	SITE_SIGNED_IN_PRIMARY_LINKS,
} from "@/src/config/navigation";
import { CART_UPDATED_EVENT } from "@/src/lib/cart";
import {
	ADDRESSES_UPDATED_EVENT,
	dispatchAddressesUpdated,
	formatAddressPillText,
	PINCODE_REGEX,
	type UserAddressDto,
} from "@/src/lib/addresses";
import { authClient } from "@/src/lib/auth/client";
import { BrandLockup } from "@/src/components/BrandLockup";
import { SearchBar } from "@/src/components/SearchBar";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/src/components/ui/sheet";

type ThemeMode = "light" | "dark";

const HEADER_CATEGORIES: readonly ShoppingCategory[] = [
	"All Shopping",
	"E-commerce",
	"Quick Commerce",
	"Pharma",
	"Lab Tests",
];

function normalizeHeaderCategory(raw: string | null): ShoppingCategory {
	if (!raw) return "All Shopping";
	const found = HEADER_CATEGORIES.find(
		(c) => c.toLowerCase() === raw.trim().toLowerCase(),
	);
	return found ?? "All Shopping";
}

function buildHeaderResultsHref(params: {
	q?: string;
	category?: ShoppingCategory;
	sort?: string | null;
}): string {
	const qs = new URLSearchParams();
	if (params.q?.trim()) qs.set("q", params.q.trim());
	if (params.category && params.category !== "All Shopping") {
		qs.set("category", params.category);
	}
	if (params.sort && params.sort !== "relevance") {
		qs.set("sort", params.sort);
	}
	const str = qs.toString();
	return `/results${str ? `?${str}` : ""}`;
}

function HeaderCompactSearch({ pathname }: { pathname: string }) {
	const router = useRouter();
	const searchParams = useSearchParams();
	const searchZoneRef = useRef<HTMLDivElement>(null);

	const urlQuery = pathname === "/results" ? (searchParams.get("q") ?? "") : "";
	const urlCategory =
		pathname === "/results"
			? normalizeHeaderCategory(searchParams.get("category"))
			: "All Shopping";
	const urlSort = pathname === "/results" ? searchParams.get("sort") : null;

	const [draftQuery, setDraftQuery] = useState(urlQuery);
	const [activeCategory, setActiveCategory] = useState<ShoppingCategory>(urlCategory);
	const [isCategoryOpen, setIsCategoryOpen] = useState(false);

	useEffect(() => {
		setDraftQuery(urlQuery);
	}, [urlQuery, pathname]);

	useEffect(() => {
		if (pathname === "/results") {
			setActiveCategory(urlCategory);
		}
	}, [pathname, urlCategory]);

	useEffect(() => {
		setIsCategoryOpen(false);
	}, [pathname]);

	useEffect(() => {
		if (!isCategoryOpen) return;
		const onPointerDown = (event: PointerEvent) => {
			if (
				searchZoneRef.current &&
				!searchZoneRef.current.contains(event.target as Node)
			) {
				setIsCategoryOpen(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setIsCategoryOpen(false);
		};
		document.addEventListener("pointerdown", onPointerDown);
		document.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("pointerdown", onPointerDown);
			document.removeEventListener("keydown", onKeyDown);
		};
	}, [isCategoryOpen]);

	const handleSubmit = (submittedQuery: string) => {
		setIsCategoryOpen(false);
		router.push(
			buildHeaderResultsHref({
				q: submittedQuery,
				category: activeCategory,
				sort: urlSort,
			}),
		);
	};

	const handleClear = () => {
		setDraftQuery("");
		setIsCategoryOpen(false);
		if (pathname === "/results") {
			router.push(
				buildHeaderResultsHref({
					category: activeCategory,
					sort: urlSort,
				}),
			);
		}
	};

	const handleSelectCategory = (category: ShoppingCategory) => {
		setActiveCategory(category);
		setIsCategoryOpen(false);
		if (pathname === "/results") {
			router.replace(
				buildHeaderResultsHref({
					q: urlQuery,
					category,
					sort: urlSort,
				}),
				{ scroll: false },
			);
		}
	};

	return (
		<div ref={searchZoneRef} className="hidden md:flex flex-1 min-w-0 max-w-[440px]">
			<SearchBar
				variant="compact"
				query={draftQuery}
				onQueryChange={setDraftQuery}
				onSubmit={handleSubmit}
				onClear={handleClear}
				categories={HEADER_CATEGORIES}
				activeCategory={activeCategory}
				isCategoryOpen={isCategoryOpen}
				onToggleCategory={() => setIsCategoryOpen((prev) => !prev)}
				onSelectCategory={handleSelectCategory}
				placeholder="Search products, brands..."
			/>
		</div>
	);
}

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
	const [pinOpen, setPinOpen] = useState(false);
	const [isSigningOut, setIsSigningOut] = useState(false);
	const [theme, setTheme] = useState<ThemeMode>("light");
	const [mounted, setMounted] = useState(false);

	const [addresses, setAddresses] = useState<UserAddressDto[]>([]);
	const [quickPin, setQuickPin] = useState("");
	const [pinBusy, setPinBusy] = useState(false);
	const [detectingPin, setDetectingPin] = useState(false);
	const [pinError, setPinError] = useState<string | null>(null);
	const [cartCount, setCartCount] = useState(0);

	const accountRef = useRef<HTMLDivElement>(null);
	const pinRef = useRef<HTMLDivElement>(null);

	const { data: session, isPending: isSessionPending } = authClient.useSession();
	const user = session?.user ?? null;
	const isSignedIn = mounted && Boolean(user);

	useEffect(() => {
		const current =
			document.documentElement.dataset.theme === "dark" ? "dark" : "light";
		setTheme(current);
		setMounted(true);
	}, []);

	useEffect(() => {
		setAccountOpen(false);
		setPinOpen(false);
	}, [pathname]);

	const loadAddresses = useCallback(async () => {
		if (!user) {
			setAddresses([]);
			return;
		}
		try {
			const res = await fetch("/api/v1/user/addresses", { cache: "no-store" });
			if (!res.ok) return;
			const data = (await res.json()) as { addresses?: UserAddressDto[] };
			if (Array.isArray(data.addresses)) {
				setAddresses(data.addresses);
			}
		} catch {
			// Non-fatal in header.
		}
	}, [user]);

	const loadCartCount = useCallback(async () => {
		if (!user) {
			setCartCount(0);
			return;
		}
		try {
			const res = await fetch("/api/v1/user/cart", { cache: "no-store" });
			if (!res.ok) return;
			const data = (await res.json()) as { totalUnits?: number };
			if (typeof data.totalUnits === "number") {
				setCartCount(data.totalUnits);
			}
		} catch {
			// Non-fatal in header.
		}
	}, [user]);

	useEffect(() => {
		if (!isSignedIn) {
			setAddresses([]);
			setCartCount(0);
			return;
		}
		void loadAddresses();
		void loadCartCount();
		const onUpdated = () => void loadAddresses();
		const onCartUpdated = () => void loadCartCount();
		window.addEventListener(ADDRESSES_UPDATED_EVENT, onUpdated);
		window.addEventListener(CART_UPDATED_EVENT, onCartUpdated);
		return () => {
			window.removeEventListener(ADDRESSES_UPDATED_EVENT, onUpdated);
			window.removeEventListener(CART_UPDATED_EVENT, onCartUpdated);
		};
	}, [isSignedIn, loadAddresses, loadCartCount]);

	useEffect(() => {
		if (!accountOpen && !pinOpen) return;
		const handlePointerDown = (e: PointerEvent) => {
			const target = e.target as Node;
			if (accountOpen && accountRef.current && !accountRef.current.contains(target)) {
				setAccountOpen(false);
			}
			if (pinOpen && pinRef.current && !pinRef.current.contains(target)) {
				setPinOpen(false);
			}
		};
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				setAccountOpen(false);
				setPinOpen(false);
			}
		};
		document.addEventListener("pointerdown", handlePointerDown);
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown);
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [accountOpen, pinOpen]);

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

	const handleSelectAddress = async (addr: UserAddressDto) => {
		setPinBusy(true);
		setPinError(null);
		try {
			const res = await fetch(`/api/v1/user/addresses/${addr.id}`, {
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ isDefault: true }),
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { error?: string };
				setPinError(body.error || "Could not update active PIN.");
				return;
			}
			await loadAddresses();
			dispatchAddressesUpdated();
			setPinOpen(false);
		} finally {
			setPinBusy(false);
		}
	};

	const handleQuickPinSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setPinError(null);
		const trimmed = quickPin.trim();
		if (!PINCODE_REGEX.test(trimmed)) {
			setPinError("Enter a valid 6-digit Indian PIN code.");
			return;
		}

		setPinBusy(true);
		try {
			const matching = addresses.find((a) => a.pincode === trimmed);
			const res = matching
				? await fetch(`/api/v1/user/addresses/${matching.id}`, {
						method: "PATCH",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ isDefault: true }),
					})
				: await fetch("/api/v1/user/addresses", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ pincode: trimmed, isDefault: true }),
					});

			if (!res.ok) {
				const body = (await res.json().catch(() => ({}))) as { error?: string };
				setPinError(body.error || "Could not save PIN.");
				return;
			}

			setQuickPin("");
			await loadAddresses();
			dispatchAddressesUpdated();
			setPinOpen(false);
		} finally {
			setPinBusy(false);
		}
	};

	const handleDetectQuickPin = () => {
		if (typeof navigator === "undefined" || !navigator.geolocation) {
			setPinError("Location detection is not supported in this browser.");
			return;
		}
		setDetectingPin(true);
		setPinError(null);
		navigator.geolocation.getCurrentPosition(
			async (pos) => {
				try {
					const res = await fetch("/api/v1/user/addresses/locate", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({
							lat: pos.coords.latitude,
							lon: pos.coords.longitude,
						}),
					});
					const data = (await res.json().catch(() => ({}))) as {
						pincode?: string;
						error?: string;
					};
					if (!res.ok || !data.pincode) {
						setPinError(data.error || "Could not detect PIN code.");
						return;
					}
					setQuickPin(data.pincode);
				} catch {
					setPinError("Could not detect PIN code.");
				} finally {
					setDetectingPin(false);
				}
			},
			(err) => {
				setDetectingPin(false);
				setPinError(
					err.code === err.PERMISSION_DENIED
						? "Location permission denied. Enter PIN manually."
						: "Could not read your browser location.",
				);
			},
			{ enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
		);
	};

	const handleClearPin = async () => {
		setPinBusy(true);
		setPinError(null);
		try {
			const res = await fetch("/api/v1/user/addresses/clear-default", {
				method: "POST",
			});
			if (!res.ok) {
				setPinError("Could not clear active PIN.");
				return;
			}
			await loadAddresses();
			dispatchAddressesUpdated();
			setPinOpen(false);
		} finally {
			setPinBusy(false);
		}
	};

	const handleSignOut = async () => {
		setIsSigningOut(true);
		try {
			await authClient.signOut();
			setAccountOpen(false);
			setPinOpen(false);
			setMobileOpen(false);
			if (pathname === "/profile" || pathname === "/data" || pathname === "/cart") {
				router.push("/");
			}
			router.refresh();
		} finally {
			setIsSigningOut(false);
		}
	};

	const isDark = mounted && theme === "dark";
	const isResults = pathname === "/results";
	const isProductPage = pathname.startsWith("/product/");
	const showCompactSearch =
		isResults || pathname === "/cart" || pathname === "/profile";
	const navLinks = isProductPage
		? SITE_PRIMARY_LINKS
		: isSignedIn
			? SITE_SIGNED_IN_PRIMARY_LINKS
			: SITE_PRIMARY_LINKS;
	const displayName = user?.name?.trim() || user?.email?.split("@")[0] || "Account";
	const defaultAddress = addresses.find((a) => a.isDefault) ?? null;

	const [mobileSearchQuery, setMobileSearchQuery] = useState("");
	const handleMobileSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const q = mobileSearchQuery.trim();
		setMobileOpen(false);
		router.push(buildHeaderResultsHref({ q }));
	};

	return (
		<header
			className={`sticky top-3 sm:top-4 z-50 w-full max-w-[1380px] mx-auto px-4 sm:px-6 ${
				isProductPage ? "mb-2 sm:mb-3" : "mb-4 sm:mb-6"
			} pointer-events-none`}
		>
			{/* Keep overflow-visible and no backdrop-filter on parent so child popovers blur page content cleanly */}
			<div className="pointer-events-auto floating-glass-header w-full rounded-[20px] px-5 sm:px-7 py-3 sm:py-3.5 flex items-center justify-between gap-4 sm:gap-6 overflow-visible">
				<div
					aria-hidden="true"
					className="floating-glass-header-bg absolute inset-0 rounded-[20px] pointer-events-none -z-10"
				/>

				<div className="flex items-center gap-4 sm:gap-5 min-w-0 flex-1">
					<BrandLockup href="/" size="sm" />

					{showCompactSearch ? (
						<Suspense
							fallback={
								<div className="hidden md:block h-[42px] flex-1 max-w-[440px] min-w-[240px] rounded-full daam-shimmer" />
							}
						>
							<HeaderCompactSearch pathname={pathname} />
						</Suspense>
					) : (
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
					)}
				</div>

				<div className="flex items-center gap-2.5 shrink-0">
					{/* Signed-in Desktop PIN Pill (hidden on /product/[id] for an ultra-clean top bar) */}
					{isSignedIn && !isProductPage && (
						<div ref={pinRef} className="relative hidden md:block">
							<button
								type="button"
								onClick={() => {
									setPinOpen((prev) => !prev);
									setAccountOpen(false);
									setPinError(null);
								}}
								aria-haspopup="dialog"
								aria-expanded={pinOpen}
								className={`btn-light-pill h-[36px] px-3.5 text-[12.5px] max-w-[180px] ${
									pinOpen ? "active-glass-box" : ""
								}`}
								title="Optional delivery PIN"
							>
								<MapPin className="size-3.5 shrink-0" aria-hidden="true" />
								<span className="truncate">
									{defaultAddress
										? formatAddressPillText(defaultAddress)
										: "Add PIN"}
								</span>
								<ChevronDown className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
							</button>

							{pinOpen && (
								<div
									role="dialog"
									aria-label="Delivery PIN"
									style={{
										background: "var(--popover-surface)",
										borderColor: "var(--border-strong)",
									}}
									className="dropdown-popover absolute right-0 top-[44px] w-[308px] rounded-[22px] liquid-glass-strong p-3.5 z-50 border text-left"
								>
									<div className="flex items-center justify-between pb-2.5 border-b hairline-border">
										<span className="text-[11px] font-semibold uppercase tracking-wider ink-secondary">
											Delivery PIN
										</span>
										<Link
											href="/profile"
											onClick={() => setPinOpen(false)}
											className="text-[12px] font-medium ink-primary hover:underline no-underline"
										>
											Manage addresses →
										</Link>
									</div>

									{addresses.length > 0 && (
										<div className="mt-2.5 space-y-1.5 max-h-[170px] overflow-y-auto">
											{addresses.map((addr) => (
												<button
													key={addr.id}
													type="button"
													onClick={() => void handleSelectAddress(addr)}
													disabled={pinBusy}
													className={`w-full rounded-2xl px-3 py-2 text-left flex items-center justify-between gap-2 transition cursor-pointer ${
														addr.isDefault
															? "subtle-glass font-semibold ink-primary"
															: "hover:bg-black/5 dark:hover:bg-white/10 ink-secondary"
													}`}
												>
													<div className="min-w-0">
														<div className="text-[12.5px] font-medium ink-primary truncate">
															{addr.pincode}
															{addr.label ? ` · ${addr.label}` : ""}
														</div>
														{addr.city && (
															<div className="text-[11px] ink-muted truncate">
																{addr.city}
															</div>
														)}
													</div>
													{addr.isDefault && (
														<Check className="size-3.5 shrink-0 text-positive" aria-hidden="true" />
													)}
												</button>
											))}
										</div>
									)}

									<form onSubmit={handleQuickPinSubmit} className="mt-3 flex items-center gap-1.5">
										<input
											type="text"
											inputMode="numeric"
											maxLength={6}
											value={quickPin}
											onChange={(e) => {
												setQuickPin(e.target.value.replace(/\D/g, "").slice(0, 6));
												if (pinError) setPinError(null);
											}}
											placeholder="Enter 6-digit PIN"
											disabled={pinBusy || detectingPin}
											className="h-[34px] flex-1 min-w-0 rounded-full subtle-glass px-3.5 text-[12.5px] ink-primary placeholder:text-ink-muted focus:outline-none"
										/>
										<button
											type="button"
											onClick={handleDetectQuickPin}
											disabled={pinBusy || detectingPin}
											title="Detect PIN via browser location"
											aria-label="Detect PIN"
											className="btn-light-pill h-[34px] px-2.5 text-[11.5px] shrink-0 disabled:opacity-50"
										>
											<LocateFixed
												className={`size-3.5 ${detectingPin ? "animate-pulse" : ""}`}
												aria-hidden="true"
											/>
										</button>
										<button
											type="submit"
											disabled={pinBusy || detectingPin}
											className="btn-dark-pill h-[34px] px-3.5 text-[12px] shrink-0 disabled:opacity-50"
										>
											Save
										</button>
									</form>

									{pinError && (
										<p role="alert" className="mt-2 text-[11.5px] text-negative">
											{pinError}
										</p>
									)}

									{defaultAddress && (
										<div className="mt-2.5 pt-2.5 border-t hairline-border flex justify-end">
											<button
												type="button"
												onClick={() => void handleClearPin()}
												disabled={pinBusy}
												className="inline-flex items-center gap-1 text-[11.5px] font-medium ink-muted hover:ink-primary cursor-pointer"
											>
												<X className="size-3" aria-hidden="true" />
												<span>Clear PIN</span>
											</button>
										</div>
									)}
								</div>
							)}
						</div>
					)}

					{/* Signed-in Desktop Cart Pill */}
					{isSignedIn && (
						<Link
							href="/cart"
							className={`hidden md:inline-flex relative w-10 h-10 !p-0 no-underline ${
								pathname === "/cart" ? "btn-dark-pill" : "btn-light-pill"
							}`}
							title="Open Universal Cart"
							aria-label={`Open Universal Cart (${cartCount} items)`}
						>
							<ShoppingBag className="size-[18px]" aria-hidden="true" />
							{cartCount > 0 && (
								<span className="absolute -top-1.5 -right-1.5 min-w-[19px] h-[19px] px-1 rounded-full btn-dark-pill !text-[10.5px] font-semibold flex items-center justify-center pointer-events-none">
									{cartCount}
								</span>
							)}
						</Link>
					)}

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

					{/* Desktop Auth Control (on /product/[id] keep right controls minimal: Theme + Sign in / Cart) */}
					{(!isProductPage || (!isSessionPending && !user)) && (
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
									onClick={() => {
										setAccountOpen((prev) => !prev);
										setPinOpen(false);
									}}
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
					)}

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
							<SheetContent className="liquid-glass-strong border-l border-hairline overflow-y-auto">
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
									{showCompactSearch && (
										<form onSubmit={handleMobileSearchSubmit} className="mb-2 flex items-center gap-1.5">
											<div className="relative flex-1 min-w-0">
												<Search
													className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 ink-muted"
													aria-hidden="true"
												/>
												<input
													type="text"
													value={mobileSearchQuery}
													onChange={(e) => setMobileSearchQuery(e.target.value)}
													placeholder="Search products..."
													aria-label="Search products"
													className="h-9 w-full rounded-full subtle-glass pl-8 pr-3 text-xs ink-primary placeholder:text-ink-muted focus:outline-none"
												/>
											</div>
											<button
												type="submit"
												className="btn-dark-pill h-9 px-3 text-xs shrink-0"
											>
												Go
											</button>
										</form>
									)}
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
										<div className="mt-2 space-y-2">
											{/* Mobile Delivery PIN Box */}
											<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-3 space-y-2">
												<div className="flex items-center justify-between gap-2">
													<span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
														<MapPin className="size-3.5" aria-hidden="true" />
														<span>
															{defaultAddress
																? formatAddressPillText(defaultAddress)
																: "Add PIN"}
														</span>
													</span>
													{defaultAddress && (
														<button
															type="button"
															onClick={() => void handleClearPin()}
															disabled={pinBusy}
															className="text-[11px] font-medium text-ink-muted hover:text-ink"
														>
															Clear
														</button>
													)}
												</div>

												<form onSubmit={handleQuickPinSubmit} className="flex items-center gap-1.5">
													<input
														type="text"
														inputMode="numeric"
														maxLength={6}
														value={quickPin}
														onChange={(e) => {
															setQuickPin(e.target.value.replace(/\D/g, "").slice(0, 6));
															if (pinError) setPinError(null);
														}}
														placeholder="6-digit PIN"
														disabled={pinBusy || detectingPin}
														className="h-8 flex-1 min-w-0 rounded-full border border-hairline bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none"
													/>
													<button
														type="button"
														onClick={handleDetectQuickPin}
														disabled={pinBusy || detectingPin}
														aria-label="Detect PIN"
														className="btn-light-pill h-8 px-2.5 text-xs shrink-0"
													>
														<LocateFixed
															className={`size-3.5 ${detectingPin ? "animate-pulse" : ""}`}
															aria-hidden="true"
														/>
													</button>
													<button
														type="submit"
														disabled={pinBusy || detectingPin}
														className="btn-dark-pill h-8 px-3 text-xs shrink-0"
													>
														Save
													</button>
												</form>

												{pinError && (
													<p role="alert" className="text-[11px] text-negative">
														{pinError}
													</p>
												)}
											</div>

											<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-3 flex flex-col gap-2">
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
													href="/cart"
													onClick={() => setMobileOpen(false)}
													className="btn-light-pill h-9 px-3.5 text-xs justify-between no-underline"
												>
													<span className="inline-flex items-center gap-1.5">
														<ShoppingBag className="size-3.5" aria-hidden="true" />
														<span>Universal Cart</span>
													</span>
													<span className="font-semibold">{cartCount}</span>
												</Link>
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
