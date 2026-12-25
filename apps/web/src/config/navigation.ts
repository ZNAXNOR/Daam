import { ISSUES_URL, LICENSE_URL, REPO_URL } from "@/src/landing/links";

export interface NavLink {
	label: string;
	href: string;
	external?: boolean;
}

export const SITE_PRIMARY_LINKS: readonly NavLink[] = [
	{ label: "How it works", href: "/#how-it-works" },
	{ label: "FAQ", href: "/#faq" },
];

export const SITE_SIGNED_IN_PRIMARY_LINKS: readonly NavLink[] = [
	{ label: "Search", href: "/" },
	{ label: "Data", href: "/data" },
	{ label: "About", href: "/about" },
];

export const SITE_CTA_LINK: NavLink = {
	label: "GitHub",
	href: REPO_URL,
	external: true,
};

export const SITE_SECONDARY_LINKS: readonly NavLink[] = [
	{ label: "Privacy", href: "/privacy" },
	{ label: "Terms", href: "/terms" },
];

export const SITE_FOOTER_LINKS: readonly NavLink[] = [
	{ label: "How it works", href: "/#how-it-works" },
	{ label: "Why trust it", href: "/#why-trust-it" },
	{ label: "FAQ", href: "/#faq" },
	{ label: "Welcome", href: "/welcome" },
	{ label: "Privacy", href: "/privacy" },
	{ label: "Terms", href: "/terms" },
	{ label: "GitHub", href: REPO_URL, external: true },
	{ label: "Report an issue", href: ISSUES_URL, external: true },
	{ label: "MIT licence", href: LICENSE_URL, external: true },
];

export const SITE_SIGNED_IN_FOOTER_LINKS: readonly NavLink[] = [
	{ label: "Search", href: "/" },
	{ label: "Data", href: "/data" },
	{ label: "About", href: "/about" },
	{ label: "Profile", href: "/profile" },
	{ label: "Welcome", href: "/welcome" },
	{ label: "Privacy", href: "/privacy" },
	{ label: "Terms", href: "/terms" },
	{ label: "GitHub", href: REPO_URL, external: true },
	{ label: "Report an issue", href: ISSUES_URL, external: true },
	{ label: "MIT licence", href: LICENSE_URL, external: true },
];
