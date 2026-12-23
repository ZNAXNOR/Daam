import type { ProductIngestItem } from "@daam/contracts";
import bundledSelectors from "../config/selectors.json";

export type AmazonSearchSelectors = typeof bundledSelectors.amazon_in.search;
export type AmazonCarouselSelectors = typeof bundledSelectors.amazon_in.carousel;

const ASIN_PATTERN = /^[A-Z0-9]{10}$/i;
const PRODUCT_PATH_PATTERN = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?]|$)/i;
const PRODUCT_LINK_SELECTOR = 'a[href*="/dp/"], a[href*="/gp/product/"]';
const RUPEE_PRICE_PATTERN = /₹\s?([\d,]+(?:\.\d+)?)/;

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

function readCardBrand(root: Element): string | null {
	const candidate = queryFirst(root, [
		'[data-cy="title-recipe"] h2.a-size-mini span',
		'[data-cy="title-recipe"] h2.a-size-mini',
		"h2.a-size-mini span",
	]);
	const brand = candidate?.textContent?.replace(/\s+/g, " ").trim() ?? "";
	if (!brand || brand.length > 40 || brand.split(" ").length > 4) {
		return null;
	}
	return brand;
}

function readCardTitle(root: Element, selectors: string[]): string | null {
	const brand = readCardBrand(root);
	for (const selector of selectors) {
		const candidate = queryFirst(root, [selector]);
		const title =
			candidate?.getAttribute("alt") ||
			candidate?.getAttribute("title") ||
			candidate?.textContent?.trim() ||
			candidate?.querySelector("img[alt]")?.getAttribute("alt") ||
			null;
		const cleaned =
			title
				?.replace(/^Sponsored\s+Ad\s*-\s*/i, "")
				.replace(/\s+/g, " ")
				.trim() ?? "";
		if (cleaned) {
			// Amazon.in splits the brand subheading (`h2.a-size-mini`) from the product
			// link (`a h2 span`), so prepend the brand when missing for cross-store matching.
			const withBrand =
				brand &&
				cleaned.toLowerCase() !== brand.toLowerCase() &&
				!cleaned.toLowerCase().includes(brand.toLowerCase())
					? `${brand} ${cleaned}`
					: cleaned;
			return withBrand.slice(0, 300);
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
		const baseHref =
			root.ownerDocument?.location?.href ??
			(typeof location !== "undefined" ? location.href : "https://www.amazon.in/");
		const url = new URL(rawUrl, baseHref);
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

function getUniqueAsins(root: Element): Set<string> {
	const asins = new Set<string>();
	const candidates = [
		root.getAttribute("data-asin"),
		...Array.from(root.querySelectorAll("[data-asin]")).map((el) =>
			el.getAttribute("data-asin"),
		),
		...Array.from(root.querySelectorAll<HTMLAnchorElement>(PRODUCT_LINK_SELECTOR)).map(
			(link) => link.href.match(PRODUCT_PATH_PATTERN)?.[1] ?? null,
		),
	];
	for (const candidate of candidates) {
		const asin = candidate?.trim();
		if (asin && ASIN_PATTERN.test(asin)) {
			asins.add(asin.toUpperCase());
		}
	}
	return asins;
}

function hasPriceIndicator(root: Element): boolean {
	return (
		root.matches(".a-price, [class*='price']") ||
		root.querySelector(".a-price, [class*='price']") !== null ||
		RUPEE_PRICE_PATTERN.test(root.textContent ?? "")
	);
}

export function findAnchorFallbackCards(
	root: ParentNode,
	capturedAsins: ReadonlySet<string>,
): Element[] {
	const cards = new Set<Element>();
	const queuedAsins = new Set(capturedAsins);
	const links = [
		...(root instanceof HTMLAnchorElement && root.matches(PRODUCT_LINK_SELECTOR) ? [root] : []),
		...root.querySelectorAll<HTMLAnchorElement>(PRODUCT_LINK_SELECTOR),
	];
	for (const link of links) {
		const asin = link.href.match(PRODUCT_PATH_PATTERN)?.[1]?.toUpperCase();
		if (!asin || !ASIN_PATTERN.test(asin) || queuedAsins.has(asin)) {
			continue;
		}

		let ancestor = link.parentElement;
		for (let depth = 1; ancestor && depth <= 5; depth += 1, ancestor = ancestor.parentElement) {
			if (depth < 2) {
				continue;
			}
			const asins = getUniqueAsins(ancestor);
			if (asins.size <= 1 && asins.has(asin) && hasPriceIndicator(ancestor)) {
				cards.add(ancestor);
				queuedAsins.add(asin);
				break;
			}
		}
	}
	return [...cards];
}

function readFallbackCardPrice(card: Element): number | null {
	const priceElements = [
		...(card.matches(".a-price, [class*='price']") ? [card] : []),
		...card.querySelectorAll(".a-price, [class*='price']"),
	];
	for (const element of priceElements) {
		const priceText = element.textContent ?? "";
		const match = priceText.match(RUPEE_PRICE_PATTERN);
		const matchedPrice = match?.[1];
		if (matchedPrice) {
			const price = Number(matchedPrice.replaceAll(",", ""));
			if (Number.isFinite(price) && price > 0) {
				return Math.round(price);
			}
		}
	}
	const match = (card.textContent ?? "").match(RUPEE_PRICE_PATTERN);
	if (!match) {
		return null;
	}
	const matchedPrice = match[1];
	if (!matchedPrice) {
		return null;
	}
	const price = Number(matchedPrice.replaceAll(",", ""));
	return Number.isFinite(price) && price > 0 ? Math.round(price) : null;
}

export function extractAnchorFallbackCard(card: Element): ProductIngestItem | null {
	const links = Array.from(card.querySelectorAll<HTMLAnchorElement>(PRODUCT_LINK_SELECTOR));
	const link = links.find((candidate) => {
		const asin = candidate.href.match(PRODUCT_PATH_PATTERN)?.[1];
		return asin !== undefined && getUniqueAsins(card).has(asin.toUpperCase());
	});
	const productId = link?.href.match(PRODUCT_PATH_PATTERN)?.[1]?.toUpperCase();
	const uniqueAsins = getUniqueAsins(card);
	if (!link || !productId || uniqueAsins.size !== 1 || !ASIN_PATTERN.test(productId)) {
		return null;
	}

	const heading = card.querySelector("h1, h2, h3, h4");
	const title =
		link.textContent?.replace(/\s+/g, " ").trim() ||
		link.querySelector("img[alt]")?.getAttribute("alt")?.trim() ||
		heading?.textContent?.replace(/\s+/g, " ").trim() ||
		null;
	const dealPrice = readFallbackCardPrice(card);
	if (!title || dealPrice === null) {
		return null;
	}
	return makeItem(productId, title.slice(0, 300), dealPrice, readImageUrl(card), "search");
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
