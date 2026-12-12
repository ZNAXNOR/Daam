(function (config) {
	const productPathPattern = /\/dp\/([A-Z0-9]{10})(?:[/?]|$)/i;
	const isProductPage = /\/(?:dp|gp\/product)\//i.test(location.pathname);
	const uniqueAsins = new Set();
	for (const link of document.querySelectorAll('a[href*="/dp/"]')) {
		const asin = link.href.match(productPathPattern)?.[1]?.toUpperCase();
		if (asin) {
			uniqueAsins.add(asin);
		}
	}

	const cardFields = new Map();
	const selectorGroups = [
		config.amazon_in.search,
		...(isProductPage ? [{ ...config.amazon_in.carousel, image: ["img"] }] : []),
	];
	for (const group of selectorGroups) {
		for (const selector of group.card) {
			try {
				for (const card of document.querySelectorAll(selector)) {
					const fields = cardFields.get(card) ?? { title: [], price: [], image: [] };
					fields.title.push(...group.title);
					fields.price.push(...group.price);
					fields.image.push(...group.image);
					cardFields.set(card, fields);
				}
			} catch {
				continue;
			}
		}
	}

	function hasContent(card, fieldSelectors) {
		return fieldSelectors.some((selector) => {
			try {
				return (
					(card instanceof Element && card.matches(selector)) ||
					card.querySelector(selector) !== null
				);
			} catch {
				return false;
			}
		});
	}

	const cardsByAsin = new Map();
	function recordMetrics(asin, card, fields) {
		const current = cardsByAsin.get(asin) ?? {
			title: false,
			price: false,
			image: false,
		};
		current.title ||= hasContent(card, fields.title);
		current.price ||= hasContent(card, fields.price);
		current.image ||= hasContent(card, fields.image);
		cardsByAsin.set(asin, current);
	}

	if (isProductPage) {
		const mainAsin =
			location.pathname.match(productPathPattern)?.[1]?.toUpperCase() ??
			document.querySelector("input#ASIN, input[name='ASIN']")?.value;
		if (mainAsin && /^[A-Z0-9]{10}$/i.test(mainAsin)) {
			recordMetrics(mainAsin.toUpperCase(), document, {
				title: config.amazon_in.title,
				price: config.amazon_in.dealPrice,
				image: config.amazon_in.imageUrl,
			});
		}
	}

	for (const [card, fields] of cardFields) {
		const asinCandidates = [
			card.getAttribute("data-asin"),
			...Array.from(card.querySelectorAll("[data-asin]")).map((node) =>
				node.getAttribute("data-asin"),
			),
			...Array.from(card.querySelectorAll('a[href*="/dp/"]')).map(
				(link) => link.href.match(productPathPattern)?.[1] ?? null,
			),
		];
		const asin = asinCandidates
			.find((candidate) => typeof candidate === "string" && /^[A-Z0-9]{10}$/i.test(candidate))
			?.toUpperCase();
		if (asin) {
			recordMetrics(asin, card, fields);
		}
	}

	const cards = [...cardsByAsin.values()];
	return {
		totalUniqueAsins: uniqueAsins.size,
		cardsMatched: cards.length,
		withTitle: cards.filter((card) => card.title).length,
		withPrice: cards.filter((card) => card.price).length,
		withImage: cards.filter((card) => card.image).length,
	};
});
