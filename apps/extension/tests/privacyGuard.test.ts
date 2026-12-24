import { describe, expect, it } from "vitest";
import { isAllowedCatalogUrl } from "../src/bridge/privacyGuard";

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
			"https://store.example.com/api/checkout/summary",
			"https://store.example.com/orders/12345",
			"https://store.example.com/my-orders",
			"https://store.example.com/prescriptions/upload",
			"https://store.example.com/reports/patient-1",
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
});
