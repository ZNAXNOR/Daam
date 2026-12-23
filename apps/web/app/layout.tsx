import type { Metadata } from "next";
import { Open_Sans, Playfair_Display } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

// Open Sans is the extension popup's UI font; `latin-ext` carries the ₹ glyph.
const openSans = Open_Sans({
	subsets: ["latin", "latin-ext"],
	variable: "--font-open-sans",
	display: "swap",
});

// The Daam logo: Playfair Display SemiBold, as on the UI/UX and Dev/trial branches.
const playfairDisplay = Playfair_Display({
	subsets: ["latin"],
	weight: "600",
	variable: "--font-playfair",
	display: "swap",
});

export const metadata: Metadata = {
	title: "Daam — Price intelligence and fake-discount detector",
	description:
		"Daam is a free, open-source browser extension that shows whether an online discount is real, using crowdsourced price history.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="en" className={`${openSans.variable} ${playfairDisplay.variable}`}>
			<body className="font-sans">{children}</body>
		</html>
	);
}
