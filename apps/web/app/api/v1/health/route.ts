import { NextResponse } from "next/server";
import { logger } from "@/src/logger";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
	const url = new URL(request.url);
	if (url.searchParams.get("db") !== "1") {
		return NextResponse.json(
			{
				status: "ok",
				uptimeSeconds: Math.floor(process.uptime()),
				timestamp: new Date().toISOString(),
			},
			{ headers: { "Cache-Control": "no-store" } },
		);
	}

	try {
		const [{ db }, { sql }] = await Promise.all([
			import("@/src/db"),
			import("drizzle-orm"),
		]);
		const startedAt = performance.now();
		await db.execute(sql`select 1`);
		return NextResponse.json(
			{
				status: "ok",
				db: "up",
				latencyMs: Math.max(0, Math.round(performance.now() - startedAt)),
			},
			{ headers: { "Cache-Control": "no-store" } },
		);
	} catch {
		logger.dbConnectionFailed();
		return NextResponse.json(
			{ status: "error", db: "down" },
			{ status: 503, headers: { "Cache-Control": "no-store" } },
		);
	}
}
