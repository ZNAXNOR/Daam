import type { Metadata, Viewport } from "next";
import { Inter, Open_Sans, Playfair_Display } from "next/font/google";
import type { ReactNode } from "react";
import { SiteFooter } from "@/src/components/layout/SiteFooter";
import { SiteHeader } from "@/src/components/layout/SiteHeader";
import "./globals.css";

const openSans = Open_Sans({
	subsets: ["latin", "latin-ext"],
	variable: "--font-open-sans",
	display: "swap",
});

const inter = Inter({
	subsets: ["latin"],
	weight: ["400", "500", "600", "700"],
	variable: "--font-inter",
	display: "swap",
});

const playfairDisplay = Playfair_Display({
	subsets: ["latin"],
	weight: ["600", "700"],
	variable: "--font-playfair",
	display: "swap",
});

export const metadata: Metadata = {
	title: "Daam — Price intelligence and fake-discount detector",
	description:
		"Daam is a free, open-source browser extension that shows whether an online discount is real, using crowdsourced price history.",
};

export const viewport: Viewport = {
	themeColor: "#d5dce6",
};

const themeInitScript = `
(() => {
  try {
    const savedTheme = localStorage.getItem('daam-theme');
    if (savedTheme === 'dark' || savedTheme === 'light') {
      document.documentElement.dataset.theme = savedTheme;
    } else {
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.dataset.theme = prefersDark ? 'dark' : 'light';
    }
  } catch (_) {
    document.documentElement.dataset.theme = 'light';
  }
})();
`;

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html
			lang="en"
			data-theme="light"
			suppressHydrationWarning
			className={`${openSans.variable} ${inter.variable} ${playfairDisplay.variable}`}
		>
			<head>
				<script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
			</head>
			<body className="flex min-h-screen flex-col bg-canvas font-sans text-ink antialiased">
				<SiteHeader />
				<div className="flex flex-1 flex-col">{children}</div>
				<SiteFooter />
			</body>
		</html>
	);
}
