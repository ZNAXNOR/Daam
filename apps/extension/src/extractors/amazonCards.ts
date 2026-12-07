import type { ProductIngestItem } from "@daam/contracts";
import bundledSelectors from "../config/selectors.json";

export type AmazonSearchSelectors = typeof bundledSelectors.amazon_in.search;
export type AmazonCarouselSelectors = typeof bundledSelectors.amazon_in.carousel;

const ASIN_PATTERN = /^[A-Z0-9]{10}$/i;
const PRODUCT_PATH_PATTERN = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?]|$)/i;

function queryFirst(root: Element, selectors: string[]): Element | null {
	for (const selector of selectors) {
		try {
			const match = root.querySelector(selector);
			if (match) {
				return match;
			}
		} catch {
			continue;
		}
	}
	return null;
}

function readText(root: Element, selectors: string[]): string | null {
	return queryFirst(root, selectors)?.textContent?.trim() || null;
}

function parsePrice(value: string | null): number | null {
	const match = value?.replace(/\s/g, "").match(/\d[\d,]*(?:\.\d+)?/);
	if (!match) {
		return null;
	}
	const price = Number(match[0].replaceAll(",", ""));
	return Number.isFinite(price) && price > 0 ? Math.round(price) : null;
}

function readImageUrl(root: Element, selectors?: string[]): string | null {
	const image = selectors ? queryFirst(root, selectors) : queryFirst(root, ["img"]);
	const rawUrl =
		image?.getAttribute("data-old-hires") ??
		image?.getAttribute("data-src") ??
		image?.getAttribute("src");
	if (!rawUrl) {
		return null;
	}
	try {
		const url = new URL(rawUrl, location.href);
		return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
	} catch {
		return null;
	}
}

function readAsin(card: Element): string | null {
	const candidates = [
		card.getAttribute("data-asin"),
		...Array.from(card.querySelectorAll("[data-asin]")).map((el) =>
			el.getAttribute("data-asin"),
		),
		...Array.from(card.querySelectorAll<HTMLAnchorElement>('a[href*="/dp/"], a[href*="/gp/product/"]'))
			.map((link) => link.href.match(PRODUCT_PATH_PATTERN)?.[1] ?? null),
	];
	const asin = candidates.find((candidate) => candidate && ASIN_PATTERN.test(candidate));
	return asin?.toUpperCase() ?? null;
}

function makeItem(
	productId: string,
	title: string,
	dealPrice: number,
	imageUrl: string | null,
	source: "search" | "carousel",
): ProductIngestItem {
	return {
		productId,
		title,
		dealPrice,
		...(imageUrl ? { imageUrl } : {}),
		currency: "INR",
		inStock: true,
		timestamp: Date.now(),
		source,
	};
}

export function extractSearchCard(
	card: Element,
	selectors: AmazonSearchSelectors,
): ProductIngestItem | null {
	const productId = card.getAttribute("data-asin")?.trim().toUpperCase();
	if (!productId || !ASIN_PATTERN.test(productId)) {
		return null;
	}
	const title = readText(card, selectors.title);
	const dealPrice = parsePrice(readText(card, selectors.price));
	if (!title || dealPrice === null) {
		return null;
	}

	const item = makeItem(
		productId,
		title,
		dealPrice,
		readImageUrl(card, selectors.image),
		"search",
	);
	if (selectors.sponsored && queryFirst(card, selectors.sponsored)) {
		item.isSponsored = true;
	}
	const mrp = parsePrice(readText(card, selectors.mrp));
	if (mrp !== null) {
		item.mrp = mrp;
	}
	return item;
}

export function extractCarouselCard(
	card: Element,
	selectors: AmazonCarouselSelectors,
): ProductIngestItem | null {
	const productId = readAsin(card);
	if (!productId) {
		return null;
	}

	const dealPrice = parsePrice(readText(card, selectors.price));
	const title =
		card.querySelector("img[alt]")?.getAttribute("alt")?.trim() ||
		card.querySelector<HTMLAnchorElement>('a[href*="/dp/"], a[href*="/gp/product/"]')
			?.textContent?.trim() ||
		card.querySelector("[title]")?.getAttribute("title")?.trim() ||
		null;
	if (!title || dealPrice === null) {
		return null;
	}

	return makeItem(productId, title, dealPrice, readImageUrl(card), "carousel");
}
