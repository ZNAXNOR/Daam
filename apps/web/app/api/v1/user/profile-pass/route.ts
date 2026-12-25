import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/src/db";
import { userProfiles } from "@/src/db/schema";
import { getCurrentUser } from "@/src/lib/auth/server";
import {
	HANDLE_REGEX,
	PASS_ACCENT_HEXES,
	RESERVED_HANDLES,
	type ProfilePassDto,
} from "@/src/lib/profilePass";

const UpdateProfilePassSchema = z.object({
	handle: z
		.string()
		.trim()
		.toLowerCase()
		.regex(
			HANDLE_REGEX,
			"Handle must be 3–24 characters using lowercase letters, numbers, or underscores.",
		)
		.optional(),
	bio: z.string().trim().max(160).nullable().optional(),
	passAccent: z.string().trim().optional(),
	isPublic: z.boolean().optional(),
	displayName: z.string().trim().max(80).nullable().optional(),
});

function toDto(row: typeof userProfiles.$inferSelect): ProfilePassDto {
	return {
		id: row.id,
		handle: row.handle,
		displayName: row.displayName,
		avatarUrl: row.avatarUrl,
		bio: row.bio,
		passAccent: row.passAccent,
		isPublic: row.isPublic,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

function buildBaseHandle(name: string | null | undefined, email: string): string {
	const raw = (name?.trim() || email.split("@")[0] || "daam_user")
		.toLowerCase()
		.replace(/[^a-z0-9_]+/g, "_")
		.replace(/^_+|_+$/g, "");
	const candidate = raw.slice(0, 18);
	if (candidate.length < 3 || RESERVED_HANDLES.has(candidate)) {
		return "daam_user";
	}
	return candidate;
}

async function generateUniqueHandle(
	name: string | null | undefined,
	email: string,
): Promise<string> {
	const base = buildBaseHandle(name, email);
	for (let attempt = 0; attempt < 6; attempt += 1) {
		const suffix =
			attempt === 0
				? ""
				: `_${Math.floor(1000 + Math.random() * 9000)}`;
		const candidate = `${base.slice(0, 24 - suffix.length)}${suffix}`;
		if (RESERVED_HANDLES.has(candidate)) continue;
		const existing = await db
			.select({ id: userProfiles.id })
			.from(userProfiles)
			.where(eq(userProfiles.handle, candidate))
			.limit(1);
		if (existing.length === 0) {
			return candidate;
		}
	}
	return `daam_${Date.now().toString(36).slice(-8)}`;
}

export const dynamic = "force-dynamic";

export async function GET() {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const existing = await db
		.select()
		.from(userProfiles)
		.where(eq(userProfiles.userId, user.id))
		.limit(1);

	if (existing.length === 0) {
		const handle = await generateUniqueHandle(user.name, user.email);
		const inserted = await db
			.insert(userProfiles)
			.values({
				userId: user.id,
				handle,
				displayName: user.name?.trim() || null,
				avatarUrl: user.image?.trim() || null,
				passAccent: PASS_ACCENT_HEXES[0],
				isPublic: true,
			})
			.returning();
		return NextResponse.json(
			{ profilePass: toDto(inserted[0]) },
			{ headers: { "Cache-Control": "no-store" } },
		);
	}

	const row = existing[0];
	const nextDisplayName = user.name?.trim() || null;
	const nextAvatarUrl = user.image?.trim() || null;

	if (row.displayName !== nextDisplayName || row.avatarUrl !== nextAvatarUrl) {
		const updated = await db
			.update(userProfiles)
			.set({
				displayName: nextDisplayName,
				avatarUrl: nextAvatarUrl,
				updatedAt: new Date(),
			})
			.where(eq(userProfiles.userId, user.id))
			.returning();
		return NextResponse.json(
			{ profilePass: toDto(updated[0]) },
			{ headers: { "Cache-Control": "no-store" } },
		);
	}

	return NextResponse.json(
		{ profilePass: toDto(row) },
		{ headers: { "Cache-Control": "no-store" } },
	);
}

export async function PATCH(request: Request) {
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

	const parsed = UpdateProfilePassSchema.safeParse(rawBody);
	if (!parsed.success) {
		return NextResponse.json(
			{ error: parsed.error.issues[0]?.message || "Invalid Profile Pass payload." },
			{ status: 400 },
		);
	}

	const { handle, bio, passAccent, isPublic, displayName } = parsed.data;

	if (handle && RESERVED_HANDLES.has(handle)) {
		return NextResponse.json(
			{ error: "That handle is reserved. Please choose another." },
			{ status: 400 },
		);
	}

	if (passAccent && !PASS_ACCENT_HEXES.includes(passAccent)) {
		return NextResponse.json(
			{ error: "Invalid Profile Pass accent color." },
			{ status: 400 },
		);
	}

	if (handle) {
		const taken = await db
			.select({ id: userProfiles.id })
			.from(userProfiles)
			.where(and(eq(userProfiles.handle, handle), ne(userProfiles.userId, user.id)))
			.limit(1);
		if (taken.length > 0) {
			return NextResponse.json(
				{ error: "That handle is already taken." },
				{ status: 409 },
			);
		}
	}

	const updates: {
		handle?: string;
		bio?: string | null;
		passAccent?: string;
		isPublic?: boolean;
		displayName?: string | null;
		updatedAt: Date;
	} = {
		updatedAt: new Date(),
	};

	if (handle !== undefined) updates.handle = handle;
	if (bio !== undefined) updates.bio = bio && bio.length > 0 ? bio : null;
	if (passAccent !== undefined) updates.passAccent = passAccent;
	if (isPublic !== undefined) updates.isPublic = isPublic;
	if (displayName !== undefined) {
		updates.displayName =
			displayName && displayName.length > 0 ? displayName : null;
	}

	const updated = await db
		.update(userProfiles)
		.set(updates)
		.where(eq(userProfiles.userId, user.id))
		.returning();

	if (updated.length === 0) {
		return NextResponse.json(
			{ error: "Profile Pass not found." },
			{ status: 404 },
		);
	}

	return NextResponse.json({ profilePass: toDto(updated[0]) });
}
