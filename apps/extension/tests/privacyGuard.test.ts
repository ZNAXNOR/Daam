import { describe, expect, it } from "vitest";
import { isAllowedCatalogUrl, isPrivatePath } from "../src/bridge/privacyGuard";

describe("isAllowedCatalogUrl", () => {
	it("allows public catalog, search, and PDP endpoints matching allowlist", () => {
		const allowlist = [/^https:\/\/api\.example\.com\/v1\/(catalog|search|product)/i];
		expect(isAllowedCatalogUrl("https://api.example.com/v1/catalog/milk", allowlist)).toBe(true);
		expect(isAllowedCatalogUrl("https://api.example.com/v1/search?q=dolo", allowlist)).toBe(true);
		expect(isAllowedCatalogUrl("https://api.example.com/v1/product/123", allowlist)).toBe(true);
		expect(isAllowedCatalogUrl("https://other.example.com/v1/catalog/milk", allowlist)).toBe(false);
	});

	it("strictly blocks private paths even when an overly broad allowlist is supplied", () => {
		const overlyBroadAllowlist = [/.*/];
		const blockedUrls = [
			"https://store.example.com/cart",
			"https://store.example.com/gp/cart/view.html",
			"https://store.example.com/your-orders",
			"https://store.example.com/api/checkout/summary",
			"https://store.example.com/orders/12345",
			"https://store.example.com/my-orders",
			"https://store.example.com/prescriptions/upload",
			"https://store.example.com/reports/patient-1",
			"https://store.example.com/lab-reports/1",
			"https://store.example.com/consult/doctor",
			"https://store.example.com/patients/profile",
			"https://store.example.com/bookings/slot",
			"https://store.example.com/account/settings",
			"https://store.example.com/payment/init",
			"https://store.example.com/auth/otp",
		];

		for (const url of blockedUrls) {
			expect(isAllowedCatalogUrl(url, overlyBroadAllowlist)).toBe(false);
		}
	});

	it("does not false-positive on product slugs or query parameters", () => {
		const allowedUrls = [
			"https://www.amazon.in/Family-Pack-Biscuits/dp/B012345678?ref=nav_youraccount_btn",
			"https://www.amazon.in/Pay-On-Delivery-Watch/dp/B012345678",
			"https://www.flipkart.com/plus-size-shirt/p/itm123?account_ref=1",
			"https://pharmeasy.in/online-medicine-order/dolo-650-123",
		];
		for (const url of allowedUrls) {
			expect(isPrivatePath(url)).toBe(false);
		}
	});
});
