import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/src/db";
import { userProfiles } from "@/src/db/schema";
import { getPassAccentGradient } from "@/src/lib/profilePass";
import { Badge } from "@/src/components/ui/badge";

export const dynamic = "force-dynamic";

interface PublicPassProps {
	params: Promise<{ handle: string }>;
}

function getInitials(name: string | null, handle: string): string {
	const source = (name || handle || "DA").trim();
	const parts = source.split(/\s+/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
	}
	return source.slice(0, 2).toUpperCase();
}

export async function generateMetadata({ params }: PublicPassProps): Promise<Metadata> {
	const { handle } = await params;
	const normalized = handle.trim().toLowerCase();

	const rows = await db
		.select({
			handle: userProfiles.handle,
			displayName: userProfiles.displayName,
			isPublic: userProfiles.isPublic,
		})
		.from(userProfiles)
		.where(and(eq(userProfiles.handle, normalized), eq(userProfiles.isPublic, true)))
		.limit(1);

	if (rows.length === 0) {
		return { title: "Profile Pass Not Found — Daam" };
	}

	const titleName = rows[0].displayName || `@${rows[0].handle}`;
	return {
		title: `${titleName} (@${rows[0].handle}) — Daam Pass`,
		description: `Public Daam Profile Pass for @${rows[0].handle}.`,
	};
}

export default async function PublicProfilePassPage({ params }: PublicPassProps) {
	const { handle } = await params;
	const normalized = handle.trim().toLowerCase();

	const rows = await db
		.select({
			handle: userProfiles.handle,
			displayName: userProfiles.displayName,
			avatarUrl: userProfiles.avatarUrl,
			bio: userProfiles.bio,
			passAccent: userProfiles.passAccent,
			createdAt: userProfiles.createdAt,
		})
		.from(userProfiles)
		.where(and(eq(userProfiles.handle, normalized), eq(userProfiles.isPublic, true)))
		.limit(1);

	if (rows.length === 0) {
		notFound();
	}

	const pass = rows[0];
	const memberSince = pass.createdAt.toLocaleDateString("en-IN", {
		month: "short",
		year: "numeric",
	});

	return (
		<main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-5 py-12 sm:px-6">
			<section className="liquid-glass-strong w-full rounded-[28px] p-6 relative overflow-hidden">
				<div
					className="h-24 -mx-6 -mt-6 mb-4 px-6 pt-4 flex items-start justify-between"
					style={{ background: getPassAccentGradient(pass.passAccent) }}
				>
					<span className="inline-flex items-center gap-1.5 bg-white/15 text-white text-[10.5px] font-semibold tracking-wider px-3 py-1 rounded-full border border-white/20">
						<span className="size-1.5 rounded-full bg-[#4ade80]" />
						DAAM PASS
					</span>
					<Badge variant="secondary" className="bg-white/15 text-white border-white/20">
						Member since {memberSince}
					</Badge>
				</div>

				<div className="flex items-end justify-start -mt-12 mb-3 px-1">
					{pass.avatarUrl ? (
						<img
							src={pass.avatarUrl}
							alt={pass.displayName || `@${pass.handle}`}
							referrerPolicy="no-referrer"
							className="size-18 rounded-full object-cover shadow-md ring-[3px] ring-white dark:ring-[#16171b]"
						/>
					) : (
						<div className="flex size-18 items-center justify-center rounded-full bg-[#0c0d10] text-xl font-semibold text-white shadow-md ring-[3px] ring-white dark:bg-[#272a34] dark:ring-[#16171b]">
							{getInitials(pass.displayName, pass.handle)}
						</div>
					)}
				</div>

				<div className="px-1">
					<h1 className="font-display text-2xl font-semibold ink-primary leading-tight">
						{pass.displayName || `@${pass.handle}`}
					</h1>
					<p className="text-sm font-medium ink-secondary mt-0.5">@{pass.handle}</p>

					{pass.bio && (
						<p className="mt-3 text-sm ink-secondary leading-relaxed">{pass.bio}</p>
					)}
				</div>

				<div className="mt-6 pt-5 border-t hairline-border flex flex-col gap-2.5">
					<Link
						href="/"
						className="btn-dark-pill w-full h-[44px] text-sm no-underline"
					>
						Visit Daam
					</Link>
				</div>
			</section>
		</main>
	);
}
