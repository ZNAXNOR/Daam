import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { isRateLimited } from "@/src/api/rateLimiter";
import { db } from "@/src/db";
import { userProfiles } from "@/src/db/schema";
import { getCurrentUser } from "@/src/lib/auth/server";
import { RESERVED_HANDLES } from "@/src/lib/profilePass";
import {
	deletePublicObject,
	extractOwnedObjectKey,
	isStorageConfigured,
	uploadPublicObject,
} from "@/src/lib/storage";

const MAX_AVATAR_BYTES = 256 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);

function detectImageFormat(
	bytes: Uint8Array,
): { ext: "webp" | "jpg" | "png"; contentType: string } | null {
	if (bytes.length < 12) return null;

	// WebP: "RIFF" .... "WEBP"
	if (
		bytes[0] === 0x52 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x46 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x45 &&
		bytes[10] === 0x42 &&
		bytes[11] === 0x50
	) {
		return { ext: "webp", contentType: "image/webp" };
	}

	// JPEG: FF D8 FF
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return { ext: "jpg", contentType: "image/jpeg" };
	}

	// PNG: 89 50 4E 47 0D 0A 1A 0A
	if (
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47 &&
		bytes[4] === 0x0d &&
		bytes[5] === 0x0a &&
		bytes[6] === 0x1a &&
		bytes[7] === 0x0a
	) {
		return { ext: "png", contentType: "image/png" };
	}

	return null;
}

async function generateFallbackHandle(
	name: string | null | undefined,
	email: string,
): Promise<string> {
	const raw = (name?.trim() || email.split("@")[0] || "daam_user")
		.toLowerCase()
		.replace(/[^a-z0-9_]+/g, "_")
		.replace(/^_+|_+$/g, "");
	const base =
		raw.length >= 3 && !RESERVED_HANDLES.has(raw) ? raw.slice(0, 18) : "daam_user";

	for (let attempt = 0; attempt < 6; attempt += 1) {
		const suffix =
			attempt === 0 ? "" : `_${Math.floor(1000 + Math.random() * 9000)}`;
		const candidate = `${base.slice(0, 24 - suffix.length)}${suffix}`;
		if (RESERVED_HANDLES.has(candidate)) continue;
		const taken = await db
			.select({ id: userProfiles.id })
			.from(userProfiles)
			.where(eq(userProfiles.handle, candidate))
			.limit(1);
		if (taken.length === 0) return candidate;
	}
	return `daam_${Date.now().toString(36).slice(-8)}`;
}

export async function POST(request: Request) {
	if (
		isRateLimited(request, {
			scope: "user-avatar",
			windowMs: 60 * 60 * 1000,
			maxRequests: 15,
			ipWindowMs: 60 * 60 * 1000,
			maxIpRequests: 30,
		})
	) {
		return NextResponse.json(
			{ error: "Too many avatar uploads. Please try again later." },
			{ status: 429 },
		);
	}

	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	if (!isStorageConfigured()) {
		return NextResponse.json(
			{ error: "Object storage is not configured on this server." },
			{ status: 503 },
		);
	}

	let formData: FormData;
	try {
		formData = await request.formData();
	} catch {
		return NextResponse.json({ error: "Invalid multipart form data." }, { status: 400 });
	}

	const file = formData.get("file");
	if (!(file instanceof File)) {
		return NextResponse.json({ error: "Image file is required." }, { status: 400 });
	}

	if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) {
		return NextResponse.json(
			{ error: "Avatar image must be 256 KB or smaller." },
			{ status: 400 },
		);
	}

	if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
		return NextResponse.json(
			{ error: "Only WebP, JPEG, and PNG images are supported." },
			{ status: 400 },
		);
	}

	const bytes = new Uint8Array(await file.arrayBuffer());
	const detected = detectImageFormat(bytes);
	if (!detected) {
		return NextResponse.json(
			{ error: "Uploaded file is not a valid WebP, JPEG, or PNG image." },
			{ status: 400 },
		);
	}

	const key = `avatars/${user.id}/${crypto.randomUUID()}.${detected.ext}`;
	const avatarUrl = await uploadPublicObject({
		key,
		body: bytes,
		contentType: detected.contentType,
		cacheControl: "public, max-age=31536000, immutable",
	});

	const ownedPrefix = `avatars/${user.id}/`;
	const existing = await db
		.select({ id: userProfiles.id, avatarUrl: userProfiles.avatarUrl })
		.from(userProfiles)
		.where(eq(userProfiles.userId, user.id))
		.limit(1);

	if (existing.length > 0) {
		const prevKey = extractOwnedObjectKey(existing[0].avatarUrl, ownedPrefix);
		await db
			.update(userProfiles)
			.set({ avatarUrl, updatedAt: new Date() })
			.where(eq(userProfiles.userId, user.id));
		if (prevKey && prevKey !== key) {
			await deletePublicObject(prevKey).catch(() => {});
		}
	} else {
		const handle = await generateFallbackHandle(user.name, user.email);
		await db.insert(userProfiles).values({
			userId: user.id,
			handle,
			displayName: user.name?.trim() || null,
			avatarUrl,
			isPublic: true,
		});
	}

	return NextResponse.json({ avatarUrl }, { status: 200 });
}

export async function DELETE() {
	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const ownedPrefix = `avatars/${user.id}/`;
	const existing = await db
		.select({ id: userProfiles.id, avatarUrl: userProfiles.avatarUrl })
		.from(userProfiles)
		.where(eq(userProfiles.userId, user.id))
		.limit(1);

	const keysToDelete = new Set<string>();
	const profileKey = extractOwnedObjectKey(existing[0]?.avatarUrl, ownedPrefix);
	if (profileKey) keysToDelete.add(profileKey);
	const userImageKey = extractOwnedObjectKey(user.image, ownedPrefix);
	if (userImageKey) keysToDelete.add(userImageKey);

	for (const key of keysToDelete) {
		await deletePublicObject(key).catch(() => {});
	}

	if (existing.length > 0) {
		await db
			.update(userProfiles)
			.set({ avatarUrl: null, updatedAt: new Date() })
			.where(eq(userProfiles.userId, user.id));
	}

	return NextResponse.json({ ok: true });
}
