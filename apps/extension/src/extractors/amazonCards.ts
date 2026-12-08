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

function readCardTitle(root: Element, selectors: string[]): string | null {
	for (const selector of selectors) {
		const candidate = queryFirst(root, [selector]);
		const title =
			candidate?.getAttribute("alt") ||
			candidate?.getAttribute("title") ||
			candidate?.textContent?.trim() ||
			candidate?.querySelector("img[alt]")?.getAttribute("alt") ||
			null;
		const normalized = title?.replace(/\s+/g, " ").trim().slice(0, 300) ?? "";
		if (normalized) {
			return normalized;
		}
	}
	return null;
}

function readPrice(root: Element, selectors: string[]): number | null {
	for (const selector of selectors) {
		try {
			const candidates = [
				...(root.matches(selector) ? [root] : []),
				...root.querySelectorAll(selector),
			];
			for (const candidate of candidates) {
				const price =
					parsePrice(candidate.getAttribute("data-csa-c-price-to-pay")) ??
					parsePrice(candidate.textContent);
				if (price !== null) {
					return price;
				}
			}
		} catch {
			continue;
		}
	}
	return null;
}

function readFallbackPrice(card: Element): number | null {
	const secondaryOffer = card.querySelector('[data-cy="secondary-offer-recipe"]');
	return (
		(secondaryOffer
			? readPrice(secondaryOffer, ["[data-csa-c-price-to-pay]"])
			: null) ??
		readPrice(card, ["[data-csa-c-price-to-pay]"]) ??
		(secondaryOffer ? parsePrice(secondaryOffer.textContent) : null)
	);
}

function parsePrice(value: string | null): number | null {
	const candidates = value?.replace(/\s/g, "").match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
	for (const candidate of candidates) {
		const price = Number(candidate.replaceAll(",", ""));
		if (Number.isFinite(price) && price > 0) {
			const roundedPrice = Math.round(price);
			if (roundedPrice > 0) {
				return roundedPrice;
			}
		}
	}
	return null;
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
		card.getAttribute("data-asin")?.trim(),
		...Array.from(card.querySelectorAll("[data-asin]")).map((el) =>
			el.getAttribute("data-asin")?.trim(),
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
	const productId = readAsin(card);
	if (!productId) {
		return null;
	}
	const priceScope = card.querySelector('[data-cy="price-recipe"]') ?? card;
	const title = readCardTitle(card, selectors.title);
	let dealPrice = readPrice(priceScope, selectors.price);
	if (dealPrice === null) {
		dealPrice = readFallbackPrice(card);
	}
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
	const mrp = readPrice(priceScope, selectors.mrp);
	if (mrp !== null && mrp > dealPrice) {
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

	const dealPrice = readPrice(card, selectors.price) ?? readFallbackPrice(card);
	const title =
		readCardTitle(card, selectors.title) ||
		card.querySelector<HTMLAnchorElement>('a[href*="/dp/"], a[href*="/gp/product/"]')
			?.textContent?.trim() ||
		card.querySelector("[title]")?.getAttribute("title")?.trim() ||
		null;
	if (!title || dealPrice === null) {
		return null;
	}

	return makeItem(productId, title, dealPrice, readImageUrl(card), "carousel");
}
