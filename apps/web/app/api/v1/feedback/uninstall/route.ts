import { NextResponse } from "next/server";
import { z } from "zod";
import { isRateLimited } from "@/src/api/rateLimiter";
import { db } from "@/src/db";
import { uninstallFeedback } from "@/src/db/schema";

const UNINSTALL_REASONS = [
	"Missing stores I use",
	"Prices didn't match checkout",
	"Too slow or buggy",
	"Didn't use it often",
	"Other",
] as const;

const UninstallFeedbackSchema = z.object({
	reason: z.enum(UNINSTALL_REASONS),
	comment: z.string().trim().max(1000).optional(),
	extensionVersion: z.string().trim().max(32).optional(),
});

export async function POST(request: Request) {
	if (
		isRateLimited(request, {
			scope: "uninstall-feedback",
			windowMs: 60 * 60 * 1000,
			maxRequests: 10,
			ipWindowMs: 60 * 60 * 1000,
			maxIpRequests: 30,
		})
	) {
		return NextResponse.json(
			{ error: "Too many feedback submissions. Please try again later." },
			{ status: 429 },
		);
	}

	let rawBody: unknown;
	try {
		rawBody = await request.json();
	} catch {
		return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
	}

	const parsed = UninstallFeedbackSchema.safeParse(rawBody);
	if (!parsed.success) {
		return NextResponse.json(
			{ error: "Invalid uninstall feedback payload." },
			{ status: 400 },
		);
	}

	const { reason, comment, extensionVersion } = parsed.data;

	await db.insert(uninstallFeedback).values({
		reason,
		comment: comment && comment.length > 0 ? comment : null,
		extensionVersion:
			extensionVersion && extensionVersion.length > 0 ? extensionVersion : null,
	});

	return NextResponse.json({ ok: true }, { status: 201 });
}
