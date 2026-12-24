import { describe, expect, it } from "vitest";
import { isAllowedCatalogUrl, isPrivatePath } from "../src/bridge/privacyGuard";
import {
	parseLabTestAttributes,
	parsePharmaAttributes,
} from "../src/extractors/pharmaLabData";

describe("pharmaLabData & healthcare privacy guard", () => {
	it("parses medicine pack formats and saltComposition", () => {
		expect(
			parsePharmaAttributes(
				"Dolo 650mg Strip of 15 Tablets",
				"Paracetamol   (650mg)",
				"rx",
			),
		).toEqual({
			packSize: "15 tabs",
			unitQty: 15,
			unit: "tabs",
			saltComposition: "Paracetamol (650mg)",
			subStore: "rx",
		});

		expect(
			parsePharmaAttributes("Benadryl Syrup Bottle of 100 ml", undefined, "otc"),
		).toEqual({
			packSize: "100 ml",
			unitQty: 100,
			unit: "ml",
			subStore: "otc",
		});

		expect(parsePharmaAttributes("Volini Gel Tube of 30 g")).toEqual({
			packSize: "30 g",
			unitQty: 30,
			unit: "g",
		});
	});

	it("parses lab test parameterCount, reportHours, and labPartner", () => {
		expect(
			parseLabTestAttributes(
				"Comprehensive Full Body Checkup Includes 89 tests Reports in 6 hrs",
				"Orange Health Labs",
			),
		).toEqual({
			parameterCount: 89,
			unitQty: 89,
			unit: "tests",
			reportHours: 6,
			labPartner: "Orange Health Labs",
			subStore: "labs",
		});

		expect(
			parseLabTestAttributes("Thyroid Profile 65 Parameters Reports within 2 days"),
		).toEqual({
			parameterCount: 65,
			unitQty: 65,
			unit: "tests",
			reportHours: 48,
			subStore: "labs",
		});

		expect(
			parseLabTestAttributes("CBC Test 24 tests included Same day reports"),
		).toEqual({
			parameterCount: 24,
			unitQty: 24,
			unit: "tests",
			reportHours: 12,
			subStore: "labs",
		});
	});

	it("strictly blocks all healthcare/medical private paths", () => {
		const allowAll = [/.*/];
		const blockedPaths = [
			"https://www.1mg.com/prescriptions/upload",
			"https://www.1mg.com/reports/123",
			"https://www.1mg.com/consult/doctor",
			"https://pharmeasy.in/doctor/appointment",
			"https://pharmeasy.in/health-records/view",
			"https://www.truemeds.in/rx-upload",
			"https://www.netmeds.com/patients/profile",
			"https://www.orangehealth.in/bookings/slot",
			"https://www.orangehealth.in/my-reports/abc",
			"https://www.orangehealth.in/family/members",
			"https://www.1mg.com/medical-history",
			"https://pharmeasy.in/diagnostics-orders/99",
		];

		for (const url of blockedPaths) {
			expect(isPrivatePath(url)).toBe(true);
			expect(isAllowedCatalogUrl(url, allowAll)).toBe(false);
		}
	});
});
