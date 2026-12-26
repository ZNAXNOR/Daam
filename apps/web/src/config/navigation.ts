import { REPO_URL } from "@/src/landing/links";

export interface NavLink {
	label: string;
	href: string;
	external?: boolean;
}

export const SITE_PRIMARY_LINKS: readonly NavLink[] = [
	{ label: "How it works", href: "/#how-it-works" },
	{ label: "FAQ", href: "/#faq" },
	{ label: "Data", href: "/data" },
	{ label: "About", href: "/about" },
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
	{ label: "Privacy", href: "/privacy" },
	{ label: "Terms", href: "/terms" },
	{ label: "support.daam@gmail.com", href: "mailto:support.daam@gmail.com" },
];

export const SITE_SIGNED_IN_FOOTER_LINKS: readonly NavLink[] = [
	{ label: "Privacy", href: "/privacy" },
	{ label: "Terms", href: "/terms" },
	{ label: "support.daam@gmail.com", href: "mailto:support.daam@gmail.com" },
];
