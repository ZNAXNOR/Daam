import type { ExtractorReportRequest, ExtractorReportResponse } from "@daam/contracts";
import { isExtractorReportRequest } from "@daam/contracts";
import { and, eq, lt, sql } from "drizzle-orm";
import { normalizeRoutePattern } from "@daam/contracts";
import { db } from "@/src/db";
import { isReportRateLimited } from "@/src/api/rateLimiter";
import { reportedIssues } from "@/src/db/schema";
import { logger } from "@/src/logger";

const reportLocks = new Map<string, Promise<void>>();
const PENDING_ISSUE_NUMBER = 0;
const PENDING_ISSUE_URL = "";
const PENDING_CLAIM_TTL_MS = 5 * 60 * 1000;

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

async function claimOrFindExistingIssue(
	report: ExtractorReportRequest,
	fingerprint: string,
): Promise<
	| { claimed: true; recover: boolean }
	| { claimed: false; response: ExtractorReportResponse }
> {
	const now = new Date();
	const routePattern = normalizeRoutePattern(report.platform, new URL(report.url).pathname);
	const [claim] = await db
		.insert(reportedIssues)
		.values({
			fingerprint,
			platform: report.platform,
			asin: report.asin || null,
			issueNumber: PENDING_ISSUE_NUMBER,
			issueUrl: PENDING_ISSUE_URL,
			status: "DETECTED",
			routePattern,
			selectorVersion: report.selectorVersion,
			errorType: "MANUAL_REPORT",
			updatedAt: now,
		})
		.onConflictDoNothing({ target: reportedIssues.fingerprint })
		.returning({ id: reportedIssues.id });
	if (claim) {
		return { claimed: true, recover: false };
	}

	const [existing] = await db
		.select()
		.from(reportedIssues)
		.where(eq(reportedIssues.fingerprint, fingerprint))
		.limit(1);
	if (!existing) {
		throw new Error("Unable to resolve the extractor report claim.");
	}

	if (existing.issueNumber === PENDING_ISSUE_NUMBER) {
		const staleBefore = new Date(Date.now() - PENDING_CLAIM_TTL_MS);
		const [reclaimed] = await db
			.update(reportedIssues)
			.set({ updatedAt: now })
			.where(
				and(
					eq(reportedIssues.id, existing.id),
					eq(reportedIssues.issueNumber, PENDING_ISSUE_NUMBER),
					lt(reportedIssues.updatedAt, staleBefore),
				),
			)
			.returning({ id: reportedIssues.id });
		if (!reclaimed) {
			throw new Error("Extractor report claim is already in progress.");
		}
		return { claimed: true, recover: true };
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
		claimed: false,
		response: {
			status: "existing",
			issueNumber: updated?.issueNumber ?? existing.issueNumber,
			issueUrl: updated?.issueUrl ?? existing.issueUrl,
		},
	};
}

async function findGithubIssueByFingerprint(
	repository: string,
	token: string,
	fingerprint: string,
): Promise<{ issueNumber: number; issueUrl: string } | null> {
	const query = new URLSearchParams({
		q: `repo:${repository} is:issue in:body "${fingerprint}"`,
	});
	const response = await fetch(`https://api.github.com/search/issues?${query}`, {
		headers: {
			Accept: "application/vnd.github+json",
			Authorization: `Bearer ${token}`,
			"X-GitHub-Api-Version": "2022-11-28",
		},
		cache: "no-store",
	});
	if (!response.ok) {
		throw new Error(`GitHub issue search failed with status ${response.status}.`);
	}
	const result: unknown = await response.json();
	if (
		typeof result !== "object" ||
		result === null ||
		!("items" in result) ||
		!Array.isArray(result.items)
	) {
		throw new Error("GitHub returned an invalid issue search response.");
	}
	for (const item of result.items) {
		if (
			typeof item === "object" &&
			item !== null &&
			"number" in item &&
			typeof item.number === "number" &&
			"html_url" in item &&
			typeof item.html_url === "string" &&
			"body" in item &&
			typeof item.body === "string" &&
			item.body.includes(`<!-- daam-fingerprint:${fingerprint} -->`)
		) {
			return { issueNumber: item.number, issueUrl: item.html_url };
		}
	}
	return null;
}

async function createOrReuseIssue(
	report: ExtractorReportRequest,
	fingerprint: string,
	pageUrl: string,
): Promise<ExtractorReportResponse> {
	const token = process.env.GITHUB_ISSUES_TOKEN;
	const repository = process.env.GITHUB_REPO;
	if (!token || !repository || !/^[\w.-]+\/[\w.-]+$/.test(repository)) {
		throw new Error("GitHub issue reporting is not configured.");
	}

	const claim = await claimOrFindExistingIssue(report, fingerprint);
	if (!claim.claimed) {
		return claim.response;
	}

	let preservePendingClaim = claim.recover;
	try {
		const recovered = claim.recover
			? await findGithubIssueByFingerprint(repository, token, fingerprint)
			: null;
		if (recovered) {
			preservePendingClaim = true;
			const [updated] = await db
				.update(reportedIssues)
				.set({
					issueNumber: recovered.issueNumber,
					issueUrl: recovered.issueUrl,
					updatedAt: new Date(),
				})
				.where(eq(reportedIssues.fingerprint, fingerprint))
				.returning({ id: reportedIssues.id });
			if (!updated) {
				throw new Error("Unable to recover the extractor report claim.");
			}
			return {
				status: "existing",
				issueNumber: recovered.issueNumber,
				issueUrl: recovered.issueUrl,
			};
		}
		preservePendingClaim = false;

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
		preservePendingClaim = true;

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
		const [updated] = await db
			.update(reportedIssues)
			.set({
				issueNumber: issue.number,
				issueUrl,
				updatedAt: new Date(),
			})
			.where(
				and(
					eq(reportedIssues.fingerprint, fingerprint),
					eq(reportedIssues.issueNumber, PENDING_ISSUE_NUMBER),
				),
			)
			.returning({ id: reportedIssues.id });
		if (!updated) {
			throw new Error("Unable to complete the extractor report claim.");
		}
		return { status: "created", issueNumber: issue.number, issueUrl };
	} catch (error) {
		if (!preservePendingClaim) {
			await db
				.delete(reportedIssues)
				.where(
					and(
						eq(reportedIssues.fingerprint, fingerprint),
						eq(reportedIssues.issueNumber, PENDING_ISSUE_NUMBER),
					),
				);
		}
		throw error;
	}
}

export async function POST(request: Request): Promise<Response> {
	if (isReportRateLimited(request)) {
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
