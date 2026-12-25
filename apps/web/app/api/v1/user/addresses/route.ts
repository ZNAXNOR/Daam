import { NextResponse } from "next/server";
import { count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/src/db";
import { userAddresses } from "@/src/db/schema";
import { getCurrentUser } from "@/src/lib/auth/server";

const MAX_USER_ADDRESSES = 5;
const PINCODE_REGEX = /^[1-9][0-9]{5}$/;

const CreateAddressSchema = z.object({
	pincode: z
		.string()
		.trim()
		.regex(PINCODE_REGEX, "Enter a valid 6-digit Indian PIN code."),
	label: z.string().trim().max(40).optional(),
	city: z.string().trim().max(60).optional(),
	addressLine: z.string().trim().max(160).optional(),
	isDefault: z.boolean().optional(),
});

export const dynamic = "force-dynamic";

export async function GET() {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const rows = await db
		.select()
		.from(userAddresses)
		.where(eq(userAddresses.userId, user.id))
		.orderBy(desc(userAddresses.isDefault), desc(userAddresses.updatedAt));

	return NextResponse.json(
		{ addresses: rows },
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

	const parsed = CreateAddressSchema.safeParse(rawBody);
	if (!parsed.success) {
		const message =
			parsed.error.issues[0]?.message || "Invalid address payload.";
		return NextResponse.json({ error: message }, { status: 400 });
	}

	const existingCountRows = await db
		.select({ count: count() })
		.from(userAddresses)
		.where(eq(userAddresses.userId, user.id));
	const existingCount = existingCountRows[0]?.count ?? 0;

	if (existingCount >= MAX_USER_ADDRESSES) {
		return NextResponse.json(
			{ error: `You can save up to ${MAX_USER_ADDRESSES} addresses.` },
			{ status: 400 },
		);
	}

	const { pincode, label, city, addressLine, isDefault } = parsed.data;
	const shouldBeDefault = Boolean(isDefault);
	const now = new Date();

	const values = {
		userId: user.id,
		pincode,
		label: label && label.length > 0 ? label : null,
		city: city && city.length > 0 ? city : null,
		addressLine: addressLine && addressLine.length > 0 ? addressLine : null,
		isDefault: shouldBeDefault,
		updatedAt: now,
	};

	let created;
	if (shouldBeDefault) {
		const [, inserted] = await db.batch([
			db
				.update(userAddresses)
				.set({ isDefault: false, updatedAt: now })
				.where(eq(userAddresses.userId, user.id)),
			db.insert(userAddresses).values(values).returning(),
		]);
		created = inserted[0];
	} else {
		const inserted = await db.insert(userAddresses).values(values).returning();
		created = inserted[0];
	}

	return NextResponse.json({ address: created }, { status: 201 });
}
