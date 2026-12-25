import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/src/db";
import { userCartItems } from "@/src/db/schema";
import { getCurrentUser } from "@/src/lib/auth/server";
import { MAX_CART_QUANTITY } from "@/src/lib/cart";

const UpdateCartItemSchema = z.object({
	quantity: z.number().int().min(1).max(MAX_CART_QUANTITY).optional(),
	targetPrice: z.number().int().positive().nullable().optional(),
});

interface CartItemRouteContext {
	params: Promise<{ productId: string }>;
}

function parseProductId(raw: string): number | null {
	const num = Number(raw);
	if (!Number.isInteger(num) || num <= 0) return null;
	return num;
}

export async function PATCH(request: Request, context: CartItemRouteContext) {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const { productId: rawProductId } = await context.params;
	const productId = parseProductId(rawProductId);
	if (!productId) {
		return NextResponse.json({ error: "Invalid product ID." }, { status: 400 });
	}

	let rawBody: unknown;
	try {
		rawBody = await request.json();
	} catch {
		return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
	}

	const parsed = UpdateCartItemSchema.safeParse(rawBody);
	if (!parsed.success) {
		return NextResponse.json(
			{ error: parsed.error.issues[0]?.message || "Invalid cart update payload." },
			{ status: 400 },
		);
	}

	const updates: {
		quantity?: number;
		targetPrice?: number | null;
		updatedAt: Date;
	} = {
		updatedAt: new Date(),
	};

	if (parsed.data.quantity !== undefined) {
		updates.quantity = parsed.data.quantity;
	}
	if (parsed.data.targetPrice !== undefined) {
		updates.targetPrice = parsed.data.targetPrice;
	}

	const updated = await db
		.update(userCartItems)
		.set(updates)
		.where(
			and(eq(userCartItems.userId, user.id), eq(userCartItems.productId, productId)),
		)
		.returning();

	if (updated.length === 0) {
		return NextResponse.json({ error: "Cart item not found." }, { status: 404 });
	}

	return NextResponse.json({ item: updated[0] });
}

export async function DELETE(_request: Request, context: CartItemRouteContext) {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const { productId: rawProductId } = await context.params;
	const productId = parseProductId(rawProductId);
	if (!productId) {
		return NextResponse.json({ error: "Invalid product ID." }, { status: 400 });
	}

	const deleted = await db
		.delete(userCartItems)
		.where(
			and(eq(userCartItems.userId, user.id), eq(userCartItems.productId, productId)),
		)
		.returning({ id: userCartItems.id });

	if (deleted.length === 0) {
		return NextResponse.json({ error: "Cart item not found." }, { status: 404 });
	}

	return NextResponse.json({ ok: true, productId });
}
