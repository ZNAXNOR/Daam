import { describe, expect, it } from "vitest";
import { captureScopedDomHtml } from "../src/utils/domPruner";

describe("domPruner.captureScopedDomHtml", () => {
	it("strips nav/header/footer, location widgets, PII text, and query tokens while keeping card DOM", () => {
		document.body.innerHTML = `
			<div id="navbar">
				<span id="nav-global-location-popover-link">Deliver to Mumbai 400703</span>
				<span id="nav-link-accountList">Hello, Omkar</span>
			</div>
			<div class="s-main-slot">
				<div id="contextualIngressPt">Delivery to 400703</div>
				<div data-component-type="s-search-result" data-asin="B08N5WRWNW">
					<a href="https://www.amazon.in/dp/B08N5WRWNW/ref=sr_1_1?qid=12345&tag=secret">
						<h2><span>Wireless Mouse</span></h2>
					</a>
					<span class="a-price"><span class="a-offscreen">₹999</span></span>
					<p>Contact user@example.com or 9876543210</p>
				</div>
				<script>window.__secret = "token";</script>
			</div>
			<div id="navFooter">Footer links</div>
		`;

		const result = captureScopedDomHtml({
			scopeSelectors: [".s-main-slot"],
			maxBytes: 50 * 1024,
			root: document,
		});

		expect(result.domPrunedHtml).toContain('data-asin="B08N5WRWNW"');
		expect(result.domPrunedHtml).toContain("Wireless Mouse");
		expect(result.domPrunedHtml).toContain("₹999");
		expect(result.domPrunedHtml).toContain("https://www.amazon.in/dp/B08N5WRWNW");

		expect(result.domPrunedHtml).not.toContain("navbar");
		expect(result.domPrunedHtml).not.toContain("navFooter");
		expect(result.domPrunedHtml).not.toContain("contextualIngressPt");
		expect(result.domPrunedHtml).not.toContain("Omkar");
		expect(result.domPrunedHtml).not.toContain("400703");
		expect(result.domPrunedHtml).not.toContain("user@example.com");
		expect(result.domPrunedHtml).not.toContain("9876543210");
		expect(result.domPrunedHtml).not.toContain("qid=12345");
		expect(result.domPrunedHtml).not.toContain("<script");
		expect(result.truncated).toBe(false);
	});

	it("respects maxBytes budget and marks truncated", () => {
		document.body.innerHTML = `
			<div class="s-main-slot">
				<div data-asin="B000000001"><span>First Product Title That Is Fairly Long</span></div>
				<div data-asin="B000000002"><span>Second Product Title That Is Fairly Long</span></div>
			</div>
		`;

		const result = captureScopedDomHtml({
			scopeSelectors: [".s-main-slot"],
			maxBytes: 120,
			root: document,
		});

		expect(new TextEncoder().encode(result.domPrunedHtml).byteLength).toBeLessThanOrEqual(120);
		expect(result.truncated).toBe(true);
	});
});
