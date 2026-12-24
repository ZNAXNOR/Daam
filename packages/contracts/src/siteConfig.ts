import { z } from "zod";
import { MarketplaceVerticalSchema, StorePlatformSchema } from "./platform";

export const SiteSubStoreRuleSchema = z
	.object({
		tag: z.string().trim().min(1).max(48),
		hostPattern: z.string().min(1).max(200).optional(),
		pathPattern: z.string().min(1).max(300).optional(),
		queryKey: z.string().trim().min(1).max(64).optional(),
		queryValuePattern: z.string().min(1).max(120).optional(),
		breadcrumbKeywords: z.array(z.string().trim().min(1).max(64)).max(16).optional(),
		platformOverride: StorePlatformSchema.optional(),
		verticalOverride: MarketplaceVerticalSchema.optional(),
	})
	.strict();

export type SiteSubStoreRule = z.infer<typeof SiteSubStoreRuleSchema>;

export const SiteConfigSchema = z
	.object({
		siteKey: z.string().regex(/^[a-z0-9_]+$/),
		version: z.number().int().positive(),
		defaultPlatform: StorePlatformSchema,
		defaultVertical: MarketplaceVerticalSchema,
		domains: z.array(z.string().min(3).max(120)).min(1).max(20),
		privacyExcludePatterns: z.array(z.string().min(1).max(240)).max(64),
		subStoreRules: z.array(SiteSubStoreRuleSchema).max(32).default([]),
		pdpChipAnchors: z.array(z.string().min(1).max(200)).max(24).default([]),
		listingCardSelectors: z.array(z.string().min(1).max(200)).max(24).default([]),
		priceSelectors: z.array(z.string().min(1).max(200)).max(24).default([]),
		useJsonLd: z.boolean().default(true),
		mainWorldTap: z
			.object({
				hydrationGlobals: z.array(z.string()).max(8).default([]),
				urlAllowPatterns: z.array(z.string()).max(16).default([]),
			})
			.strict()
			.nullable()
			.default(null),
	})
	.strict();

export type SiteConfig = z.infer<typeof SiteConfigSchema>;

export const SiteRegistryEntrySchema = z
	.object({
		enabled: z.boolean(),
		domains: z.array(z.string()).min(1),
		configPath: z.string().regex(/^sites\/[a-z0-9_]+\.json$/),
		sha256: z.string().regex(/^[a-f0-9]{64}$/),
		platforms: z.array(StorePlatformSchema).min(1),
	})
	.strict();

export type SiteRegistryEntry = z.infer<typeof SiteRegistryEntrySchema>;

export const SiteRegistrySchema = z
	.object({
		schemaVersion: z.literal(1),
		generatedAt: z.string().datetime(),
		sites: z.record(z.string().regex(/^[a-z0-9_]+$/), SiteRegistryEntrySchema),
	})
	.strict();

export type SiteRegistry = z.infer<typeof SiteRegistrySchema>;
