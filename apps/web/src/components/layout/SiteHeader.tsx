"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Moon, Sun } from "lucide-react";
import {
	SITE_CTA_LINK,
	SITE_PRIMARY_LINKS,
	SITE_SECONDARY_LINKS,
} from "@/src/config/navigation";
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

export function SiteHeader() {
	const pathname = usePathname();
	const [mobileOpen, setMobileOpen] = useState(false);
	const [theme, setTheme] = useState<ThemeMode>("light");
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		const current =
			document.documentElement.dataset.theme === "dark" ? "dark" : "light";
		setTheme(current);
		setMounted(true);
	}, []);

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

	const isDark = mounted && theme === "dark";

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
						{SITE_PRIMARY_LINKS.map((item) => {
							const isActive =
								!item.href.startsWith("/#") &&
								(pathname === item.href ||
									(item.href === "/search" && pathname === "/results"));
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
									{SITE_PRIMARY_LINKS.map((item) => {
										const isActive =
											!item.href.startsWith("/#") &&
											(pathname === item.href ||
												(item.href === "/search" && pathname === "/results"));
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
