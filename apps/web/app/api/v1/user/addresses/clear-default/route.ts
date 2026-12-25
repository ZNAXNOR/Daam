import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/src/db";
import { userAddresses } from "@/src/db/schema";
import { getCurrentUser } from "@/src/lib/auth/server";

export async function POST() {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	await db
		.update(userAddresses)
		.set({ isDefault: false, updatedAt: new Date() })
		.where(and(eq(userAddresses.userId, user.id), eq(userAddresses.isDefault, true)));

	return NextResponse.json({ ok: true });
}
