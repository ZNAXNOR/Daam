import { z } from "zod";

export const StorePlatformSchema = z.enum([
	"amazon_in",
	"amazon_com",
	"amazon_uk",
	"amazon_de",
	"amazon_ca",
	"amazon_jp",
	"amazon_au",
	"flipkart",
	"walmart",
	"target",
	"blinkit",
	"snapdeal",
]);

export type StorePlatform = z.infer<typeof StorePlatformSchema>;
