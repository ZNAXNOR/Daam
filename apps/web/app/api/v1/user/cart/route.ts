import { NextResponse } from "next/server";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/src/db";
import { platforms, priceHistory, products, userCartItems } from "@/src/db/schema";
import { formatMarketplaceName } from "@/src/lib/adapters/catalogAdapter";
import { getCurrentUser } from "@/src/lib/auth/server";
import { MAX_CART_ITEMS, MAX_CART_QUANTITY, type CartItemDto } from "@/src/lib/cart";

const AddToCartSchema = z.object({
	productId: z.number().int().positive(),
	quantity: z.number().int().min(1).max(MAX_CART_QUANTITY).optional(),
});

export const dynamic = "force-dynamic";

export async function GET() {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const rows = await db
		.select({
			id: userCartItems.id,
			productId: userCartItems.productId,
			quantity: userCartItems.quantity,
			savedPrice: userCartItems.savedPrice,
			targetPrice: userCartItems.targetPrice,
			createdAt: userCartItems.createdAt,
			updatedAt: userCartItems.updatedAt,
			asinOrSku: products.productId,
			title: products.title,
			brand: products.brand,
			imageUrl: products.imageUrl,
			productUrl: products.productUrl,
			marketplace: platforms.name,
		})
		.from(userCartItems)
		.innerJoin(products, eq(userCartItems.productId, products.id))
		.innerJoin(platforms, eq(products.platformId, platforms.id))
		.where(eq(userCartItems.userId, user.id))
		.orderBy(desc(userCartItems.updatedAt));

	if (rows.length === 0) {
		return NextResponse.json(
			{ items: [], totalItems: 0, totalUnits: 0 },
			{ headers: { "Cache-Control": "no-store" } },
		);
	}

	const productIds = rows.map((r) => r.productId);
	const latestSnapshots = await db
		.selectDistinctOn([priceHistory.productId], {
			productId: priceHistory.productId,
			dealPrice: priceHistory.dealPrice,
			mrp: priceHistory.mrp,
			inStock: priceHistory.inStock,
		})
		.from(priceHistory)
		.where(inArray(priceHistory.productId, productIds))
		.orderBy(priceHistory.productId, desc(priceHistory.recordedAt));

	const snapshotByProductId = new Map(
		latestSnapshots.map((snap) => [snap.productId, snap]),
	);

	const items: CartItemDto[] = rows.map((row) => {
		const snap = snapshotByProductId.get(row.productId);
		const livePrice = snap?.dealPrice ?? null;
		const priceDelta =
			livePrice !== null && row.savedPrice !== null
				? livePrice - row.savedPrice
				: null;

		return {
			id: row.id,
			productId: row.productId,
			asinOrSku: row.asinOrSku,
			title: row.title,
			brand: row.brand,
			marketplace: row.marketplace,
			marketplaceLabel: formatMarketplaceName(row.marketplace),
			imageUrl: row.imageUrl,
			productUrl: row.productUrl,
			quantity: row.quantity,
			savedPrice: row.savedPrice,
			targetPrice: row.targetPrice,
			livePrice,
			mrp: snap?.mrp ?? null,
			inStock: snap?.inStock ?? true,
			priceDelta,
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
		};
	});

	const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);

	return NextResponse.json(
		{ items, totalItems: items.length, totalUnits },
		{ headers: { "Cache-Control": "no-store" } },
	);
}

export async function POST(request: Request) {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	let rawBody: unknown;
	try {
		rawBody = await request.json();
	} catch {
		return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
	}

	const parsed = AddToCartSchema.safeParse(rawBody);
	if (!parsed.success) {
		return NextResponse.json(
			{ error: parsed.error.issues[0]?.message || "Invalid cart item." },
			{ status: 400 },
		);
	}

	const { productId } = parsed.data;
	const addQty = parsed.data.quantity ?? 1;

	const productRows = await db
		.select({ id: products.id })
		.from(products)
		.where(eq(products.id, productId))
		.limit(1);

	if (productRows.length === 0) {
		return NextResponse.json({ error: "Product not found." }, { status: 404 });
	}

	const latestPriceRows = await db
		.select({ dealPrice: priceHistory.dealPrice })
		.from(priceHistory)
		.where(eq(priceHistory.productId, productId))
		.orderBy(desc(priceHistory.recordedAt))
		.limit(1);

	const liveDealPrice = latestPriceRows[0]?.dealPrice ?? null;
	const now = new Date();

	const existing = await db
		.select()
		.from(userCartItems)
		.where(
			and(eq(userCartItems.userId, user.id), eq(userCartItems.productId, productId)),
		)
		.limit(1);

	if (existing.length > 0) {
		const nextQty = Math.min(MAX_CART_QUANTITY, existing[0].quantity + addQty);
		const updated = await db
			.update(userCartItems)
			.set({
				quantity: nextQty,
				updatedAt: now,
			})
			.where(
				and(eq(userCartItems.userId, user.id), eq(userCartItems.productId, productId)),
			)
			.returning();
		return NextResponse.json({ item: updated[0] }, { status: 200 });
	}

	const countRows = await db
		.select({ count: count() })
		.from(userCartItems)
		.where(eq(userCartItems.userId, user.id));

	if ((countRows[0]?.count ?? 0) >= MAX_CART_ITEMS) {
		return NextResponse.json(
			{ error: `You can save up to ${MAX_CART_ITEMS} items in your cart.` },
			{ status: 400 },
		);
	}

	const inserted = await db
		.insert(userCartItems)
		.values({
			userId: user.id,
			productId,
			quantity: addQty,
			savedPrice: liveDealPrice,
			updatedAt: now,
		})
		.returning();

	return NextResponse.json({ item: inserted[0] }, { status: 201 });
}

export async function DELETE() {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	await db.delete(userCartItems).where(eq(userCartItems.userId, user.id));
	return NextResponse.json({ ok: true });
}
