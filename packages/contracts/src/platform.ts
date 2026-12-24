import { z } from "zod";

export const StorePlatformSchema = z.enum([
	"amazon_in",
	"amazon_now",
	"amazon_com",
	"amazon_uk",
	"amazon_de",
	"amazon_ca",
	"amazon_jp",
	"amazon_au",
	"flipkart",
	"flipkart_minutes",
	"walmart",
	"target",
	"blinkit",
	"zepto",
	"instamart",
	"bigbasket",
	"bbnow",
	"snapdeal",
	"tata_1mg",
	"tata_1mg_labs",
	"pharmeasy",
	"pharmeasy_labs",
	"truemeds",
	"truemeds_labs",
	"netmeds",
	"orange_health",
]);

export type StorePlatform = z.infer<typeof StorePlatformSchema>;

export const MarketplaceVerticalSchema = z.enum([
	"ecommerce",
	"quick_commerce",
	"pharma",
	"lab_test",
]);

export type MarketplaceVertical = z.infer<typeof MarketplaceVerticalSchema>;

export const PLATFORM_VERTICAL_MAP: Record<StorePlatform, MarketplaceVertical> = {
	amazon_in: "ecommerce",
	amazon_com: "ecommerce",
	amazon_uk: "ecommerce",
	amazon_de: "ecommerce",
	amazon_ca: "ecommerce",
	amazon_jp: "ecommerce",
	amazon_au: "ecommerce",
	flipkart: "ecommerce",
	walmart: "ecommerce",
	target: "ecommerce",
	snapdeal: "ecommerce",
	blinkit: "quick_commerce",
	amazon_now: "quick_commerce",
	flipkart_minutes: "quick_commerce",
	zepto: "quick_commerce",
	instamart: "quick_commerce",
	bigbasket: "quick_commerce",
	bbnow: "quick_commerce",
	tata_1mg: "pharma",
	pharmeasy: "pharma",
	truemeds: "pharma",
	netmeds: "pharma",
	tata_1mg_labs: "lab_test",
	pharmeasy_labs: "lab_test",
	truemeds_labs: "lab_test",
	orange_health: "lab_test",
};

export function getVerticalForPlatform(platform: StorePlatform): MarketplaceVertical {
	return PLATFORM_VERTICAL_MAP[platform];
}
