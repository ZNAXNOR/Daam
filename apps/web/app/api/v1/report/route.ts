import type { ExtractorReportRequest, ExtractorReportResponse } from "@daam/contracts";
import { isExtractorReportRequest } from "@daam/contracts";
import { eq, sql } from "drizzle-orm";
import { db } from "@/src/db";
import { reportedIssues } from "@/src/db/schema";
import { logger } from "@/src/logger";

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;
const requestsByIp = new Map<string, number[]>();
const reportLocks = new Map<string, Promise<void>>();

function isRateLimited(request: Request): boolean {
	const forwardedFor = request.headers.get("x-forwarded-for");
	const ipAddress =
		forwardedFor?.split(",")[0]?.trim() ||
		request.headers.get("x-real-ip")?.trim() ||
		"unknown";
	const now = Date.now();
	const recentRequests = (requestsByIp.get(ipAddress) ?? []).filter(
		(timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS,
	);
	if (recentRequests.length >= MAX_REQUESTS_PER_WINDOW) {
		requestsByIp.set(ipAddress, recentRequests);
		return true;
	}

	recentRequests.push(now);
	requestsByIp.set(ipAddress, recentRequests);
	if (requestsByIp.size > 10_000) {
		for (const [ip, timestamps] of requestsByIp) {
			if (timestamps.every((timestamp) => now - timestamp >= RATE_LIMIT_WINDOW_MS)) {
				requestsByIp.delete(ip);
			}
		}
	}
	return false;
}

function makeFingerprint(report: ExtractorReportRequest): string {
	return `${report.platform}:${report.asin || "unknown"}:${report.failureReason.trim()}`;
}

function sanitizePageUrl(value: string): string | null {
	try {
		const url = new URL(value);
		if (url.protocol !== "http:" && url.protocol !== "https:") {
			return null;
		}
		return `${url.origin}${url.pathname}`;
	} catch {
		return null;
	}
}

function makeIssueBody(report: ExtractorReportRequest, pageUrl: string): string {
	const hints = report.domHints
		.slice(0, 20)
		.map((hint) => `- \`${hint.slice(0, 120)}\``)
		.join("\n");
	return [
		"An extractor diagnostic was submitted from the Daam extension.",
		"",
		`- Platform: \`${report.platform}\``,
		`- Product ID: \`${report.asin?.slice(0, 80) || "unknown"}\``,
		`- Page: ${pageUrl}`,
		`- Selector version: \`${report.selectorVersion.slice(0, 80)}\``,
		`- Failure: ${report.failureReason.trim().slice(0, 300)}`,
		"",
		"DOM hints:",
		hints || "- None",
		"",
		`<!-- daam-fingerprint:${makeFingerprint(report)} -->`,
	].join("\n");
}

async function withFingerprintLock<T>(
	fingerprint: string,
	action: () => Promise<T>,
): Promise<T> {
	const previous = reportLocks.get(fingerprint) ?? Promise.resolve();
	let release!: () => void;
	const current = new Promise<void>((resolve) => {
		release = resolve;
	});
	reportLocks.set(fingerprint, current);
	await previous;
	try {
		return await action();
	} finally {
		release();
		if (reportLocks.get(fingerprint) === current) {
			reportLocks.delete(fingerprint);
		}
	}
}

async function findExistingIssue(fingerprint: string): Promise<ExtractorReportResponse | null> {
	const [existing] = await db
		.select()
		.from(reportedIssues)
		.where(eq(reportedIssues.fingerprint, fingerprint))
		.limit(1);
	if (!existing) {
		return null;
	}

	const [updated] = await db
		.update(reportedIssues)
		.set({
			hitCount: sql`${reportedIssues.hitCount} + 1`,
			updatedAt: new Date(),
		})
		.where(eq(reportedIssues.id, existing.id))
		.returning();
	return {
		status: "existing",
		issueNumber: updated?.issueNumber ?? existing.issueNumber,
		issueUrl: updated?.issueUrl ?? existing.issueUrl,
	};
}

async function createOrReuseIssue(
	report: ExtractorReportRequest,
	fingerprint: string,
	pageUrl: string,
): Promise<ExtractorReportResponse> {
	const existing = await findExistingIssue(fingerprint);
	if (existing) {
		return existing;
	}

	const token = process.env.GITHUB_ISSUES_TOKEN;
	const repository = process.env.GITHUB_REPO;
	if (!token || !repository || !/^[\w.-]+\/[\w.-]+$/.test(repository)) {
		throw new Error("GitHub issue reporting is not configured.");
	}

	const title = `[Extractor] ${report.platform} ${report.asin?.slice(0, 80) || "unknown"}: ${report.failureReason.trim().slice(0, 120)}`;
	const githubResponse = await fetch(
		`https://api.github.com/repos/${repository}/issues`,
		{
			method: "POST",
			headers: {
				Accept: "application/vnd.github+json",
				Authorization: `Bearer ${token}`,
				"Content-Type": "application/json",
				"X-GitHub-Api-Version": "2022-11-28",
			},
			body: JSON.stringify({
				title: title.slice(0, 240),
				body: makeIssueBody(report, pageUrl),
				labels: ["auto-extractor-bug"],
			}),
			cache: "no-store",
		},
	);
	if (!githubResponse.ok) {
		throw new Error(`GitHub issue request failed with status ${githubResponse.status}.`);
	}

	const issue: unknown = await githubResponse.json();
	if (
		typeof issue !== "object" ||
		issue === null ||
		!("number" in issue) ||
		typeof issue.number !== "number" ||
		!("html_url" in issue) ||
		typeof issue.html_url !== "string"
	) {
		throw new Error("GitHub returned an invalid issue response.");
	}

	const issueUrl = issue.html_url;
	await db.insert(reportedIssues).values({
		fingerprint,
		platform: report.platform,
		asin: report.asin || null,
		issueNumber: issue.number,
		issueUrl,
	});
	return { status: "created", issueNumber: issue.number, issueUrl };
}

export async function POST(request: Request): Promise<Response> {
	if (isRateLimited(request)) {
		return Response.json({ error: "Too many report requests. Try again in an hour." }, {
			status: 429,
		});
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
	}
	if (!isExtractorReportRequest(body)) {
		return Response.json({ error: "Request body is not a valid extractor report." }, {
			status: 400,
		});
	}
	const pageUrl = sanitizePageUrl(body.url);
	if (
		!pageUrl ||
		body.failureReason.trim().length === 0 ||
		body.failureReason.length > 500 ||
		body.selectorVersion.length > 100 ||
		body.domHints.length > 50
	) {
		return Response.json({ error: "Report contains invalid or oversized fields." }, {
			status: 422,
		});
	}

	const fingerprint = makeFingerprint(body);
	try {
		const result = await withFingerprintLock(fingerprint, () =>
			createOrReuseIssue(body, fingerprint, pageUrl),
		);
		return Response.json(result satisfies ExtractorReportResponse);
	} catch {
		logger.reportFailed();
		return Response.json({ error: "Unable to file the extractor report." }, { status: 502 });
	}
}
