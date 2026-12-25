import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/src/db";
import { userAddresses } from "@/src/db/schema";
import { getCurrentUser } from "@/src/lib/auth/server";

const PINCODE_REGEX = /^[1-9][0-9]{5}$/;

const UpdateAddressSchema = z.object({
	pincode: z
		.string()
		.trim()
		.regex(PINCODE_REGEX, "Enter a valid 6-digit Indian PIN code.")
		.optional(),
	label: z.string().trim().max(40).nullable().optional(),
	city: z.string().trim().max(60).nullable().optional(),
	addressLine: z.string().trim().max(160).nullable().optional(),
	isDefault: z.boolean().optional(),
});

interface AddressRouteContext {
	params: Promise<{ id: string }>;
}

function parseAddressId(raw: string): number | null {
	const num = Number(raw);
	if (!Number.isInteger(num) || num <= 0) return null;
	return num;
}

export async function PATCH(request: Request, context: AddressRouteContext) {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const { id } = await context.params;
	const addressId = parseAddressId(id);
	if (!addressId) {
		return NextResponse.json({ error: "Invalid address ID." }, { status: 400 });
	}

	let rawBody: unknown;
	try {
		rawBody = await request.json();
	} catch {
		return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
	}

	const parsed = UpdateAddressSchema.safeParse(rawBody);
	if (!parsed.success) {
		const message =
			parsed.error.issues[0]?.message || "Invalid address update payload.";
		return NextResponse.json({ error: message }, { status: 400 });
	}

	const existing = await db
		.select()
		.from(userAddresses)
		.where(
			and(eq(userAddresses.id, addressId), eq(userAddresses.userId, user.id)),
		)
		.limit(1);

	if (existing.length === 0) {
		return NextResponse.json({ error: "Address not found." }, { status: 404 });
	}

	const now = new Date();
	const updates: {
		pincode?: string;
		label?: string | null;
		city?: string | null;
		addressLine?: string | null;
		isDefault?: boolean;
		updatedAt: Date;
	} = {
		updatedAt: now,
	};

	if (parsed.data.pincode !== undefined) {
		updates.pincode = parsed.data.pincode;
	}
	if (parsed.data.label !== undefined) {
		updates.label =
			parsed.data.label && parsed.data.label.length > 0
				? parsed.data.label
				: null;
	}
	if (parsed.data.city !== undefined) {
		updates.city =
			parsed.data.city && parsed.data.city.length > 0 ? parsed.data.city : null;
	}
	if (parsed.data.addressLine !== undefined) {
		updates.addressLine =
			parsed.data.addressLine && parsed.data.addressLine.length > 0
				? parsed.data.addressLine
				: null;
	}
	if (parsed.data.isDefault !== undefined) {
		updates.isDefault = parsed.data.isDefault;
	}

	let updated;
	if (parsed.data.isDefault === true) {
		const [, updatedRows] = await db.batch([
			db
				.update(userAddresses)
				.set({ isDefault: false, updatedAt: now })
				.where(eq(userAddresses.userId, user.id)),
			db
				.update(userAddresses)
				.set({ ...updates, isDefault: true })
				.where(
					and(eq(userAddresses.id, addressId), eq(userAddresses.userId, user.id)),
				)
				.returning(),
		]);
		updated = updatedRows[0];
	} else {
		const updatedRows = await db
			.update(userAddresses)
			.set(updates)
			.where(
				and(eq(userAddresses.id, addressId), eq(userAddresses.userId, user.id)),
			)
			.returning();
		updated = updatedRows[0];
	}

	return NextResponse.json({ address: updated });
}

export async function DELETE(_request: Request, context: AddressRouteContext) {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const { id } = await context.params;
	const addressId = parseAddressId(id);
	if (!addressId) {
		return NextResponse.json({ error: "Invalid address ID." }, { status: 400 });
	}

	const deleted = await db
		.delete(userAddresses)
		.where(
			and(eq(userAddresses.id, addressId), eq(userAddresses.userId, user.id)),
		)
		.returning({ id: userAddresses.id });

	if (deleted.length === 0) {
		return NextResponse.json({ error: "Address not found." }, { status: 404 });
	}

	return NextResponse.json({ ok: true, id: addressId });
}
