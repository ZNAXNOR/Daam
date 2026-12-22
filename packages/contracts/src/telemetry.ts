import { z } from "zod";
import { StorePlatformSchema, type StorePlatform } from "./platform";

const VERSION_PATTERN =
	/^(?:\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?|\d{4}\.\d{1,2}\.\d{1,2}|\d{4}-\d{2}-\d{2})$/;

const SelectorNodeSchema: z.ZodType<unknown> = z.lazy(() =>
	z.union([
		z.string().min(1).max(500),
		z.array(z.string().min(1).max(500)).max(100),
		z.record(z.string().min(1).max(80), SelectorNodeSchema).refine(
			(value) => Object.keys(value).length <= 100,
		),
	]),
);

const SelectorPlatformConfigSchema = z
	.record(z.string().min(1).max(80), SelectorNodeSchema)
	.refine((value) => Object.keys(value).length <= 100);

export const SelectorsConfigSchema = z
	.object({
		version: z.string().min(1).max(32).regex(VERSION_PATTERN),
		schemaVersion: z.literal(1),
	})
	.catchall(SelectorPlatformConfigSchema)
	.superRefine((config, context) => {
		const platforms = Object.keys(config).filter(
			(key) => key !== "version" && key !== "schemaVersion",
		);
		if (platforms.length === 0 || platforms.length > 12) {
			context.addIssue({
				code: "custom",
				message: "Selector config must include 1 to 12 platform groups.",
			});
		}
		for (const platform of platforms) {
			if (!StorePlatformSchema.safeParse(platform).success) {
				context.addIssue({
					code: "custom",
					path: [platform],
					message: "Unsupported selector platform.",
				});
			}
		}
	});

export const ExclusionsConfigSchema = z.object({
	version: z.string().min(1).max(32).regex(VERSION_PATTERN),
	schemaVersion: z.literal(1),
	globalProtocols: z.array(z.string().regex(/^[a-z][a-z\d+.-]*:$/i)).max(32),
	domains: z
		.record(
			z.string().min(1).max(253),
			z.object({
				exactPaths: z.array(z.string().min(1).max(256)).max(100),
				pathPrefixes: z.array(z.string().min(1).max(256)).max(100),
			}),
		)
		.refine((domains) => Object.keys(domains).length <= 100),
});

export const BatchTelemetrySchema = z.object({
	routePattern: z.string().min(1).max(64),
	uniqueAsins: z.number().int().nonnegative(),
	cardsMatched: z.number().int().nonnegative(),
	validItems: z.number().int().nonnegative(),
	failedCards: z.number().int().nonnegative().optional(),
	selectorVersion: z.string().min(1).max(32).regex(VERSION_PATTERN),
});

export const RequestedSnapshotSchema = z.object({
	fingerprint: z.string().min(1).max(320),
	platform: StorePlatformSchema,
	routePattern: z.string().min(1).max(64),
});

export const SelfHealSnapshotRequestSchema = z.object({
	fingerprint: z.string().min(1).max(320),
	platform: StorePlatformSchema,
	routePattern: z.string().min(1).max(64),
	selectorVersion: z.string().min(1).max(32).regex(VERSION_PATTERN),
	metrics: BatchTelemetrySchema,
	selectorHitCounts: z.record(z.string().min(1).max(300), z.number().int().nonnegative()).refine(
		(counts) => Object.keys(counts).length <= 300,
	),
	missedCardsHtml: z.string().max(150 * 1024),
	domSnippetHtml: z.string().max(150 * 1024).optional(),
	truncated: z.boolean(),
});

export type SelectorsConfig = z.infer<typeof SelectorsConfigSchema>;
export type ExclusionsConfig = z.infer<typeof ExclusionsConfigSchema>;
export type BatchTelemetry = z.infer<typeof BatchTelemetrySchema>;
export type RequestedSnapshot = z.infer<typeof RequestedSnapshotSchema>;
export type SelfHealSnapshotRequest = z.infer<typeof SelfHealSnapshotRequestSchema>;

export function normalizeRoutePattern(platform: StorePlatform, pathname: string): string {
	const pathOnly = pathname.split(/[?#]/, 1)[0] || "/";
	const normalized = `/${pathOnly.split("/").filter(Boolean).join("/")}`.toLowerCase();
	if (normalized === "/") {
		return "/";
	}

	if (platform.startsWith("amazon_")) {
		if (/^\/(?:dp|gp\/product)(?:\/|$)/.test(normalized)) {
			return "/dp";
		}
		if (/^\/(?:deals|gp\/goldbox)(?:\/|$)/.test(normalized)) {
			return "/deals";
		}
		if (/^\/gp\/bestsellers(?:\/|$)/.test(normalized)) {
			return "/gp/bestsellers";
		}
		if (/^\/s(?:\/|$)/.test(normalized)) {
			return "/s";
		}
	}

	const segments = normalized
		.split("/")
		.filter(Boolean)
		.slice(0, 2)
		.map((segment) =>
			/^[A-Z0-9]{10}$/i.test(segment) || /^\d{3,}$/.test(segment)
				? "item"
				: /^[a-z0-9_-]{1,40}$/.test(segment)
					? segment
					: "item",
		);
	return segments.length > 0 ? `/${segments.join("/")}` : "/";
}

export function compareConfigVersions(left: string, right: string): number {
	const parse = (version: string): number[] =>
		version
			.split(/[.+-]/)
			.slice(0, 3)
			.map((part) => Number.parseInt(part, 10) || 0);
	const leftParts = parse(left);
	const rightParts = parse(right);
	for (let index = 0; index < 3; index += 1) {
		const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
		if (difference !== 0) {
			return difference;
		}
	}
	return 0;
}
