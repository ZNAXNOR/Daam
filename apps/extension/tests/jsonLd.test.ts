import { describe, expect, it } from "vitest";
import { extractJsonLdProducts, extractPrimaryJsonLdProduct } from "../src/extractors/jsonLd";

function renderHtml(html: string): Document {
	document.documentElement.innerHTML = html;
	return document;
}

describe("extractPrimaryJsonLdProduct", () => {
	it("extracts a plain Product JSON-LD node", () => {
		const doc = renderHtml(`
			<html><head>
				<script type="application/ld+json">
					{
						"@context": "https://schema.org",
						"@type": "Product",
						"name": "Dolo 650 Tablet",
						"brand": { "@type": "Brand", "name": "Micro Labs" },
						"sku": "DOLO-650",
						"image": ["https://example.com/dolo.jpg"],
						"offers": {
							"@type": "Offer",
							"priceCurrency": "INR",
							"price": "30.4",
							"availability": "https://schema.org/InStock",
							"seller": { "name": "Tata 1mg" },
							"priceSpecification": { "price": "34" }
						},
						"aggregateRating": {
							"ratingValue": "4.8",
							"reviewCount": "1240"
						}
					}
				</script>
			</head><body></body></html>
		`);

		const product = extractPrimaryJsonLdProduct(doc);
		expect(product).toEqual({
			title: "Dolo 650 Tablet",
			brand: "Micro Labs",
			sku: "DOLO-650",
			mpn: null,
			gtin13: null,
			imageUrl: "https://example.com/dolo.jpg",
			currency: "INR",
			dealPrice: 30,
			mrp: 34,
			inStock: true,
			rating: 4.8,
			reviewCount: 1240,
			sellerName: "Tata 1mg",
		});
	});

	it("unwraps @graph and AggregateOffer and handles OutOfStock", () => {
		const doc = renderHtml(`
			<html><head>
				<script type="application/ld+json">
					{
						"@context": "https://schema.org",
						"@graph": [
							{ "@type": "WebPage", "name": "Ignore me" },
							{
								"@type": ["Product", "Thing"],
								"name": "Full Body Checkup",
								"brand": "Orange Health",
								"mpn": "OH-FBC",
								"gtin13": "8901234567890",
								"image": { "@type": "ImageObject", "url": "https://example.com/fbc.png" },
								"offers": {
									"@type": "AggregateOffer",
									"priceCurrency": "INR",
									"lowPrice": 999,
									"highPrice": 2499,
									"availability": "https://schema.org/OutOfStock"
								}
							}
						]
					}
				</script>
			</head><body></body></html>
		`);

		const product = extractPrimaryJsonLdProduct(doc);
		expect(product).toEqual({
			title: "Full Body Checkup",
			brand: "Orange Health",
			sku: null,
			mpn: "OH-FBC",
			gtin13: "8901234567890",
			imageUrl: "https://example.com/fbc.png",
			currency: "INR",
			dealPrice: 999,
			mrp: 2499,
			inStock: false,
			rating: null,
			reviewCount: null,
			sellerName: null,
		});
	});

	it("ignores malformed JSON-LD script tags without throwing", () => {
		const doc = renderHtml(`
			<html><head>
				<script type="application/ld+json">{ invalid json !!!</script>
				<script type="application/ld+json">{"@type":"Product","name":"Valid Item","offers":{"price":"199","priceCurrency":"INR","availability":"InStock"}}</script>
			</head><body></body></html>
		`);

		const products = extractJsonLdProducts(doc);
		expect(products).toHaveLength(1);
		expect(products[0]?.title).toBe("Valid Item");
		expect(products[0]?.dealPrice).toBe(199);
	});
});
