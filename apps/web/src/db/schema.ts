import type { ProductAttributes } from "@daam/contracts";
import {
	boolean,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	real,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

export const sellerTypeEnum = pgEnum("seller_type", ["platform", "third_party", "unknown"]);
export const marketplaceVerticalEnum = pgEnum("marketplace_vertical", [
	"ecommerce",
	"quick_commerce",
	"pharma",
	"lab_test",
]);
export const issueStatusEnum = pgEnum("issue_status", [
	"DETECTED",
	"SNAPSHOT_REQUESTED",
	"SNAPSHOT_CAPTURED",
	"RESOLVED",
]);

export const platforms = pgTable("platforms", {
	id: integer().primaryKey().generatedAlwaysAsIdentity(),
	name: text().notNull().unique(),
});

export const sellers = pgTable("sellers", {
	id: integer().primaryKey().generatedAlwaysAsIdentity(),
	platformSellerId: text("platform_seller_id").notNull().unique(),
	name: text(),
});

export const products = pgTable(
	"products",
	{
		id: integer().primaryKey().generatedAlwaysAsIdentity(),
		platformId: integer("platform_id")
			.notNull()
			.references(() => platforms.id, {
				onDelete: "restrict",
				onUpdate: "cascade",
			}),
		productId: text("product_id").notNull(),
		title: text().notNull(),
		brand: text(),
		categoryPath: text("category_path").array(),
		imageUrl: text("image_url"),
		productUrl: text("product_url"),
		vertical: marketplaceVerticalEnum("vertical").default("ecommerce").notNull(),
		attributes: jsonb("attributes").$type<ProductAttributes | null>(),
		lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "date" })
			.notNull()
			.defaultNow(),
	},
	(table) => [uniqueIndex("products_platform_product_idx").on(table.platformId, table.productId)],
);

export const priceHistory = pgTable(
	"price_history",
	{
		id: integer().primaryKey().generatedAlwaysAsIdentity(),
		productId: integer("product_id")
			.notNull()
			.references(() => products.id, {
				onDelete: "restrict",
				onUpdate: "cascade",
			}),
		sellerId: integer("seller_id")
			.notNull()
			.references(() => sellers.id, {
				onDelete: "restrict",
				onUpdate: "cascade",
			}),
		dealPrice: integer("deal_price").notNull(),
		mrp: integer(),
		deliveryEta: text("delivery_eta"),
		inStock: boolean("in_stock").notNull().default(true),
		sellerType: sellerTypeEnum("seller_type").notNull().default("unknown"),
		buyBoxPrice: integer("buy_box_price"),
		listPrice: integer("list_price"),
		couponDiscount: integer("coupon_discount"),
		shippingCost: integer("shipping_cost"),
		isLightningDeal: boolean("is_lightning_deal"),
		sellerName: text("seller_name"),
		fulfillmentType: text("fulfillment_type", {
			enum: ["amazon", "fba", "fbm", "unknown"],
		}),
		newOfferCount: integer("new_offer_count"),
		lowestNewPrice: integer("lowest_new_price"),
		salesRank: integer("sales_rank"),
		rating: real(),
		reviewCount: integer("review_count"),
		locationKey: text("location_key"),
		sourceConfidence: text("source_confidence"),
		recordedAt: timestamp("recorded_at", {
			withTimezone: true,
			mode: "date",
		})
			.notNull()
			.defaultNow(),
	},
	(table) => [
		index("price_history_product_recorded_at_idx").on(
			table.productId,
			table.recordedAt.desc(),
		),
		index("price_history_product_location_recorded_at_idx").on(
			table.productId,
			table.locationKey,
			table.recordedAt.desc(),
		),
	],
);

export const pendingPriceObservations = pgTable(
	"pending_price_observations",
	{
		id: integer().primaryKey().generatedAlwaysAsIdentity(),
		productId: integer("product_id")
			.notNull()
			.references(() => products.id, { onDelete: "cascade" }),
		locationKey: text("location_key").notNull().default(""),
		dealPrice: integer("deal_price").notNull(),
		mrp: integer(),
		sourceConfidence: text("source_confidence").notNull().default("pdp_dom"),
		reporterHash: text("reporter_hash").notNull(),
		observedAt: timestamp("observed_at", {
			withTimezone: true,
			mode: "date",
		})
			.notNull()
			.defaultNow(),
		expiresAt: timestamp("expires_at", {
			withTimezone: true,
			mode: "date",
		}).notNull(),
	},
	(table) => [
		index("pending_price_observations_product_location_expires_idx").on(
			table.productId,
			table.locationKey,
			table.expiresAt,
		),
	],
);

export const reportedIssues = pgTable(
	"reported_issues",
	{
		id: integer().primaryKey().generatedAlwaysAsIdentity(),
		fingerprint: text().notNull(),
		platform: text().notNull(),
		asin: text(),
		issueNumber: integer("issue_number").notNull(),
		issueUrl: text("issue_url").notNull(),
		status: issueStatusEnum().notNull().default("DETECTED"),
		routePattern: text("route_pattern"),
		selectorVersion: text("selector_version"),
		errorType: text("error_type", {
			enum: ["ZERO_EXTRACTION", "LOW_COVERAGE", "PARTIAL_DROP", "MANUAL_REPORT"],
		}),
		installHashes: jsonb("install_hashes").$type<string[]>().notNull().default([]),
		snapshotRequestedAt: timestamp("snapshot_requested_at", {
			withTimezone: true,
			mode: "date",
		}),
		domSnippet: text("dom_snippet"),
		diagnosticsJson: jsonb("diagnostics_json").$type<Record<string, unknown>>(),
		telegramNotifiedAt: timestamp("telegram_notified_at", {
			withTimezone: true,
			mode: "date",
		}),
		resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "date" }),
		hitCount: integer("hit_count").notNull().default(1),
		createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
			.notNull()
			.defaultNow(),
	},
	(table) => [uniqueIndex("reported_issues_fingerprint_idx").on(table.fingerprint)],
);

export const uninstallFeedback = pgTable("uninstall_feedback", {
	id: integer().primaryKey().generatedAlwaysAsIdentity(),
	reason: text().notNull(),
	comment: text(),
	extensionVersion: text("extension_version"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
		.notNull()
		.defaultNow(),
});

export const userAddresses = pgTable(
	"user_addresses",
	{
		id: integer().primaryKey().generatedAlwaysAsIdentity(),
		userId: text("user_id").notNull(),
		label: text(),
		pincode: text().notNull(),
		city: text(),
		addressLine: text("address_line"),
		isDefault: boolean("is_default").notNull().default(false),
		createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
			.notNull()
			.defaultNow(),
	},
	(table) => [index("user_addresses_user_id_idx").on(table.userId)],
);

export const userCartItems = pgTable(
	"user_cart_items",
	{
		id: integer().primaryKey().generatedAlwaysAsIdentity(),
		userId: text("user_id").notNull(),
		productId: integer("product_id")
			.notNull()
			.references(() => products.id, { onDelete: "cascade" }),
		quantity: integer().notNull().default(1),
		savedPrice: integer("saved_price"),
		targetPrice: integer("target_price"),
		createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
			.notNull()
			.defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
			.notNull()
			.defaultNow(),
	},
	(table) => [
		uniqueIndex("user_cart_items_user_product_idx").on(table.userId, table.productId),
		index("user_cart_items_user_id_idx").on(table.userId),
	],
);

export const userProfiles = pgTable("user_profiles", {
	id: integer().primaryKey().generatedAlwaysAsIdentity(),
	userId: text("user_id").notNull().unique(),
	handle: text().notNull().unique(),
	displayName: text("display_name"),
	avatarUrl: text("avatar_url"),
	bio: text(),
	passAccent: text("pass_accent").notNull().default("#15171c"),
	isPublic: boolean("is_public").notNull().default(true),
	createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
		.notNull()
		.defaultNow(),
});

export type Platform = typeof platforms.$inferSelect;
export type NewPlatform = typeof platforms.$inferInsert;
export type Seller = typeof sellers.$inferSelect;
export type NewSeller = typeof sellers.$inferInsert;
export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type PriceHistory = typeof priceHistory.$inferSelect;
export type NewPriceHistory = typeof priceHistory.$inferInsert;
export type PendingPriceObservation = typeof pendingPriceObservations.$inferSelect;
export type NewPendingPriceObservation = typeof pendingPriceObservations.$inferInsert;
export type ReportedIssue = typeof reportedIssues.$inferSelect;
export type NewReportedIssue = typeof reportedIssues.$inferInsert;
export type UninstallFeedback = typeof uninstallFeedback.$inferSelect;
export type NewUninstallFeedback = typeof uninstallFeedback.$inferInsert;
export type UserAddress = typeof userAddresses.$inferSelect;
export type NewUserAddress = typeof userAddresses.$inferInsert;
export type UserCartItem = typeof userCartItems.$inferSelect;
export type NewUserCartItem = typeof userCartItems.$inferInsert;
export type UserProfile = typeof userProfiles.$inferSelect;
export type NewUserProfile = typeof userProfiles.$inferInsert;
