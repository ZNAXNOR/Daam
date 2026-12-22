import { createHash } from "node:crypto";
import {
	compareConfigVersions,
	normalizeRoutePattern,
	type BatchTelemetry,
	type RequestedSnapshot,
	type SelfHealSnapshotRequest,
	type StorePlatform,
} from "@daam/contracts";
import { and, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/src/db";
import { reportedIssues } from "@/src/db/schema";
import { logger } from "@/src/logger";

const INSTALL_HASH_LIMIT = 20;
const SNAPSHOT_RETRY_MS = 2 * 60 * 60 * 1000;
const MAX_RECOVERY_KEYS = 500;
const MAX_HANDLED_FINGERPRINTS = 5_000;
const recoveryInstalls = new Map<string, Set<string>>();
const handledSnapshotFingerprints = new Set<string>();
const snapshotsInFlight = new Set<string>();

type SelfHealErrorType = "ZERO_EXTRACTION" | "LOW_COVERAGE";

function readIntegerSetting(name: string, fallback: number, maximum: number): number {
	const raw = process.env[name];
	if (raw === undefined || raw.trim() === "") {
		return fallback;
	}
	const value = Number(raw);
	if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
		throw new Error(`${name} must be an integer between 1 and ${maximum}.`);
	}
	return value;
}

function readRatioSetting(name: string, fallback: number): number {
	const raw = process.env[name];
	if (raw === undefined || raw.trim() === "") {
		return fallback;
	}
	const value = Number(raw);
	if (!Number.isFinite(value) || value <= 0 || value > 1) {
		throw new Error(`${name} must be greater than 0 and at most 1.`);
	}
	return value;
}

function getSettings() {
	return {
		minInstalls: readIntegerSetting("SELF_HEAL_MIN_INSTALLS", 5, INSTALL_HASH_LIMIT),
		lowCoverageRatio: readRatioSetting("SELF_HEAL_LOW_COVERAGE_RATIO", 0.5),
		recoveryRatio: readRatioSetting("SELF_HEAL_RECOVERY_RATIO", 0.8),
	};
}

function hashInstallId(installId: string | null): string | null {
	return installId
		? createHash("sha256").update(installId).digest("hex").slice(0, 20)
		: null;
}

function classifyAnomaly(
	telemetry: BatchTelemetry,
	lowCoverageRatio: number,
): SelfHealErrorType | null {
	if (telemetry.uniqueAsins >= 3 && telemetry.validItems === 0) {
		return "ZERO_EXTRACTION";
	}
	if (
		telemetry.uniqueAsins >= 8 &&
		telemetry.validItems / telemetry.uniqueAsins < lowCoverageRatio
	) {
		return "LOW_COVERAGE";
	}
	return null;
}

function fingerprintFor(
	platform: StorePlatform,
	routePattern: string,
	errorType: SelfHealErrorType,
	selectorVersion: string,
): string {
	return `${platform}:${routePattern}:${errorType}:v${selectorVersion}`;
}

function incrementInstallHashes(hash: string | null) {
	if (!hash) {
		return reportedIssues.installHashes;
	}
	const hashJson = JSON.stringify([hash]);
	return sql<string[]>`
		CASE
			WHEN ${reportedIssues.status} = 'DETECTED'
				AND jsonb_array_length(${reportedIssues.installHashes}) < ${INSTALL_HASH_LIMIT}
				AND NOT (${reportedIssues.installHashes} @> ${hashJson}::jsonb)
			THEN ${reportedIssues.installHashes} || ${hashJson}::jsonb
			ELSE ${reportedIssues.installHashes}
		END
	`;
}

async function updateSnapshotRequest(fingerprint: string, minInstalls: number) {
	const now = new Date();
	const [promoted] = await db
		.update(reportedIssues)
		.set({
			status: "SNAPSHOT_REQUESTED",
			snapshotRequestedAt: now,
			installHashes: [],
			updatedAt: now,
		})
		.where(
			and(
				eq(reportedIssues.fingerprint, fingerprint),
				eq(reportedIssues.status, "DETECTED"),
				sql`jsonb_array_length(${reportedIssues.installHashes}) >= ${minInstalls}`,
			),
		)
		.returning({
			fingerprint: reportedIssues.fingerprint,
			platform: reportedIssues.platform,
			routePattern: reportedIssues.routePattern,
		});
	if (promoted) {
		return promoted;
	}

	const staleBefore = new Date(Date.now() - SNAPSHOT_RETRY_MS);
	const [refreshed] = await db
		.update(reportedIssues)
		.set({ snapshotRequestedAt: now, updatedAt: now })
		.where(
			and(
				eq(reportedIssues.fingerprint, fingerprint),
				eq(reportedIssues.status, "SNAPSHOT_REQUESTED"),
				sql`${reportedIssues.snapshotRequestedAt} < ${staleBefore}`,
			),
		)
		.returning({
			fingerprint: reportedIssues.fingerprint,
			platform: reportedIssues.platform,
			routePattern: reportedIssues.routePattern,
		});
	if (refreshed) {
		return refreshed;
	}

	return null;
}

async function upsertAnomaly(
	platform: StorePlatform,
	routePattern: string,
	errorType: SelfHealErrorType,
	selectorVersion: string,
	installId: string | null,
	minInstalls: number,
): Promise<RequestedSnapshot | null> {
	const fingerprint = fingerprintFor(platform, routePattern, errorType, selectorVersion);
	const now = new Date();
	const installHash = hashInstallId(installId);
	const [issue] = await db
		.insert(reportedIssues)
		.values({
			fingerprint,
			platform,
			issueNumber: 0,
			issueUrl: "",
			status: "DETECTED",
			routePattern,
			selectorVersion,
			errorType,
			installHashes: installHash ? [installHash] : [],
			updatedAt: now,
		})
		.onConflictDoUpdate({
			target: reportedIssues.fingerprint,
			set: {
				hitCount: sql`${reportedIssues.hitCount} + 1`,
				...(installHash
					? { installHashes: incrementInstallHashes(installHash) }
					: {}),
				updatedAt: now,
			},
		})
		.returning({ id: reportedIssues.id });
	if (!issue) {
		throw new Error("Unable to record self-heal telemetry.");
	}

	const active = await updateSnapshotRequest(fingerprint, minInstalls);
	if (!active?.routePattern) {
		return null;
	}
	return {
		fingerprint: active.fingerprint,
		platform,
		routePattern: active.routePattern,
	};
}

function addRecoveryInstall(key: string, installHash: string, minInstalls: number): boolean {
	let installs = recoveryInstalls.get(key);
	if (!installs) {
		if (recoveryInstalls.size >= MAX_RECOVERY_KEYS) {
			const oldestKey = recoveryInstalls.keys().next().value;
			if (oldestKey) {
				recoveryInstalls.delete(oldestKey);
			}
		}
		installs = new Set<string>();
		recoveryInstalls.set(key, installs);
	}
	const wasBelowThreshold = installs.size < minInstalls;
	if (installs.size < minInstalls) {
		installs.add(installHash);
	}
	return wasBelowThreshold && installs.size >= minInstalls;
}

async function sendTelegramMessage(message: string): Promise<boolean> {
	const token = process.env.TELEGRAM_BOT_TOKEN;
	const chatId = process.env.TELEGRAM_CHAT_ID;
	if (!token || !chatId) {
		return false;
	}
	const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ chat_id: chatId, text: message, disable_web_page_preview: true }),
		signal: AbortSignal.timeout(5_000),
		cache: "no-store",
	});
	if (!response.ok) {
		throw new Error(`Telegram request failed with status ${response.status}.`);
	}
	return true;
}

function githubConfiguration(): { token: string; repository: string } | null {
	const token = process.env.GITHUB_ISSUES_TOKEN;
	const repository = process.env.GITHUB_REPO;
	return token && repository && /^[\w.-]+\/[\w.-]+$/.test(repository)
		? { token, repository }
		: null;
}

async function closeGithubIssue(issueNumber: number, fingerprint: string): Promise<void> {
	const github = githubConfiguration();
	if (!github || issueNumber <= 0) {
		return;
	}
	const headers = {
		Accept: "application/vnd.github+json",
		Authorization: `Bearer ${github.token}`,
		"X-GitHub-Api-Version": "2022-11-28",
	};
	const base = `https://api.github.com/repos/${github.repository}/issues/${issueNumber}`;
	const commentResponse = await fetch(`${base}/comments`, {
		method: "POST",
		headers: { ...headers, "Content-Type": "application/json" },
		body: JSON.stringify({ body: `Resolved by healthy Daam telemetry for \`${fingerprint}\`.` }),
		signal: AbortSignal.timeout(5_000),
		cache: "no-store",
	});
	const closeResponse = await fetch(base, {
		method: "PATCH",
		headers: { ...headers, "Content-Type": "application/json" },
		body: JSON.stringify({ state: "closed" }),
		signal: AbortSignal.timeout(5_000),
		cache: "no-store",
	});
	if (!commentResponse.ok || !closeResponse.ok) {
		throw new Error("GitHub issue recovery update failed.");
	}
}

async function resolveRecoveredIssues(
	platform: StorePlatform,
	routePattern: string,
	incomingVersion: string,
): Promise<void> {
	const candidates = await db
		.select({
			id: reportedIssues.id,
			fingerprint: reportedIssues.fingerprint,
			selectorVersion: reportedIssues.selectorVersion,
			issueNumber: reportedIssues.issueNumber,
			issueUrl: reportedIssues.issueUrl,
		})
		.from(reportedIssues)
		.where(
			and(
				eq(reportedIssues.platform, platform),
				eq(reportedIssues.routePattern, routePattern),
				inArray(reportedIssues.status, ["SNAPSHOT_REQUESTED", "SNAPSHOT_CAPTURED"]),
				isNotNull(reportedIssues.selectorVersion),
			),
		);
	const older = candidates.filter(
		(candidate) =>
			candidate.selectorVersion !== null &&
			compareConfigVersions(incomingVersion, candidate.selectorVersion) > 0,
	);
	if (older.length === 0) {
		return;
	}

	const now = new Date();
	const resolved = await db
		.update(reportedIssues)
		.set({
			status: "RESOLVED",
			resolvedAt: now,
			domSnippet: null,
			installHashes: [],
			updatedAt: now,
		})
		.where(
			and(
				inArray(
					reportedIssues.id,
					older.map((candidate) => candidate.id),
				),
				inArray(reportedIssues.status, ["SNAPSHOT_REQUESTED", "SNAPSHOT_CAPTURED"]),
				ne(reportedIssues.selectorVersion, incomingVersion),
			),
		)
		.returning({
			fingerprint: reportedIssues.fingerprint,
			issueNumber: reportedIssues.issueNumber,
			issueUrl: reportedIssues.issueUrl,
		});

	for (const issue of resolved) {
		markSnapshotHandled(issue.fingerprint);
		try {
			await closeGithubIssue(issue.issueNumber, issue.fingerprint);
		} catch {
			logger.selfHealIntegrationFailed("github-resolve");
		}
		try {
			const notified = await sendTelegramMessage(
				`Resolved: ${issue.fingerprint}${issue.issueUrl ? `\n${issue.issueUrl}` : ""}`,
			);
			if (notified) {
				await db
					.update(reportedIssues)
					.set({ telegramNotifiedAt: new Date(), updatedAt: new Date() })
					.where(eq(reportedIssues.fingerprint, issue.fingerprint));
			}
		} catch {
			logger.selfHealIntegrationFailed("telegram-resolve");
		}
	}
}

export async function processBatchTelemetry(
	platform: StorePlatform,
	telemetry: BatchTelemetry,
	installId: string | null,
): Promise<RequestedSnapshot | undefined> {
	const settings = getSettings();
	const routePattern = normalizeRoutePattern(platform, telemetry.routePattern);
	const isProductDetailRoute = platform.startsWith("amazon_") && routePattern === "/dp";
	const errorType = isProductDetailRoute
		? null
		: classifyAnomaly(telemetry, settings.lowCoverageRatio);
	let requestedSnapshot: RequestedSnapshot | null = null;
	if (errorType) {
		requestedSnapshot = await upsertAnomaly(
			platform,
			routePattern,
			errorType,
			telemetry.selectorVersion,
			installId,
			settings.minInstalls,
		);
	}

	if (
		installId &&
		telemetry.uniqueAsins >= 5 &&
		telemetry.validItems / telemetry.uniqueAsins >= settings.recoveryRatio
	) {
		const installHash = hashInstallId(installId);
		const key = `${platform}:${routePattern}:v${telemetry.selectorVersion}`;
		if (
			installHash &&
			addRecoveryInstall(key, installHash, settings.minInstalls)
		) {
			await resolveRecoveredIssues(platform, routePattern, telemetry.selectorVersion);
		}
	}
	return requestedSnapshot ?? undefined;
}

function markSnapshotHandled(fingerprint: string): void {
	if (handledSnapshotFingerprints.has(fingerprint)) {
		return;
	}
	if (handledSnapshotFingerprints.size >= MAX_HANDLED_FINGERPRINTS) {
		const oldest = handledSnapshotFingerprints.values().next().value;
		if (oldest) {
			handledSnapshotFingerprints.delete(oldest);
		}
	}
	handledSnapshotFingerprints.add(fingerprint);
}

export function isSnapshotHandled(fingerprint: string): boolean {
	return handledSnapshotFingerprints.has(fingerprint);
}

function findObviousPii(value: string): boolean {
	return (
		/<\s*script\b/i.test(value) ||
		/\b(?:hello|hi)\s*,?\s+[A-Z][A-Za-z'-]{1,60}/i.test(value) ||
		/\bdeliver(?:y)?\s+to\b[^<\n]{0,120}/i.test(value) ||
		/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(value) ||
		/(?<!\d)(?:\+?91[\s.-]?)?(?:[6-9]\d{2}[\s.-]?\d{3}[\s.-]?\d{4}|[6-9]\d{4}[\s.-]?\d{5})(?!\d)/.test(
			value,
		) ||
		/\b(?:address|deliver(?:y)?|location|pincode|pin\s*code)\b[^0-9\n]{0,80}\b\d{6}\b/i.test(
			value,
		) ||
		/(?:\?|&)[^\s<>"'&#=]+=[^\s&<>"'#]*/i.test(value) ||
		/\b(?:qid|tag|ref|token|access_token|auth|signature|sig|k|keywords|searchTerm|x-amz-[\w-]+)=/i.test(
			value,
		)
	);
}

function makeSnapshotIssueBody(snapshot: SelfHealSnapshotRequest): string {
	const snippet = [
		snapshot.missedCardsHtml,
		snapshot.domSnippetHtml ?? "",
	]
		.filter(Boolean)
		.join("\n")
		.slice(0, 12_000)
		.replace(/```/g, "&#96;&#96;&#96;");
	return [
		"Daam requested a scoped, PII-scrubbed snapshot after repeated extraction failures.",
		"",
		`- Fingerprint: \`${snapshot.fingerprint}\``,
		`- Platform: \`${snapshot.platform}\``,
		`- Route: \`${snapshot.routePattern}\``,
		`- Selector version: \`${snapshot.selectorVersion}\``,
		`- Metrics: \`${JSON.stringify(snapshot.metrics)}\``,
		"",
		"Selector hit counts:",
		"```json",
		JSON.stringify(snapshot.selectorHitCounts, null, 2)
			.slice(0, 4_000)
			.replace(/```/g, "&#96;&#96;&#96;"),
		"```",
		"",
		`Snapshot truncated: \`${snapshot.truncated}\``,
		"",
		"Scoped DOM:",
		"```html",
		snippet || "(empty)",
		"```",
		"",
		`<!-- daam-fingerprint:${snapshot.fingerprint} -->`,
	].join("\n");
}

async function createSnapshotGithubIssue(
	snapshot: SelfHealSnapshotRequest,
): Promise<{ issueNumber: number; issueUrl: string }> {
	const github = githubConfiguration();
	if (!github) {
		throw new Error("GitHub issue reporting is not configured.");
	}
	const response = await fetch(
		`https://api.github.com/repos/${github.repository}/issues`,
		{
			method: "POST",
			headers: {
				Accept: "application/vnd.github+json",
				Authorization: `Bearer ${github.token}`,
				"Content-Type": "application/json",
				"X-GitHub-Api-Version": "2022-11-28",
			},
			body: JSON.stringify({
				title: `[Self-heal] ${snapshot.platform} ${snapshot.routePattern} ${snapshot.selectorVersion}`.slice(
					0,
					240,
				),
				body: makeSnapshotIssueBody(snapshot),
				labels: ["auto-extractor-bug"],
			}),
			signal: AbortSignal.timeout(8_000),
			cache: "no-store",
		},
	);
	if (!response.ok) {
		throw new Error(`GitHub snapshot issue request failed with status ${response.status}.`);
	}
	const result: unknown = await response.json();
	if (
		typeof result !== "object" ||
		result === null ||
		!("number" in result) ||
		typeof result.number !== "number" ||
		!("html_url" in result) ||
		typeof result.html_url !== "string"
	) {
		throw new Error("GitHub returned an invalid snapshot issue response.");
	}
	return { issueNumber: result.number, issueUrl: result.html_url };
}

export async function captureSelfHealSnapshot(
	snapshot: SelfHealSnapshotRequest,
): Promise<{ captured: boolean; issueUrl?: string }> {
	if (
		isSnapshotHandled(snapshot.fingerprint) ||
		snapshotsInFlight.has(snapshot.fingerprint)
	) {
		return { captured: false };
	}
	snapshotsInFlight.add(snapshot.fingerprint);
	try {
		return await captureSelfHealSnapshotOnce(snapshot);
	} finally {
		snapshotsInFlight.delete(snapshot.fingerprint);
	}
}

async function captureSelfHealSnapshotOnce(
	snapshot: SelfHealSnapshotRequest,
): Promise<{ captured: boolean; issueUrl?: string }> {
	const domSnippet = [snapshot.missedCardsHtml, snapshot.domSnippetHtml ?? ""]
		.filter(Boolean)
		.join("\n");
	if (findObviousPii(domSnippet)) {
		throw new Error("Snapshot contains data rejected by the privacy guard.");
	}

	const diagnosticsJson = {
		metrics: snapshot.metrics,
		selectorHitCounts: snapshot.selectorHitCounts,
		truncated: snapshot.truncated,
	};
	const [captured] = await db
		.update(reportedIssues)
		.set({
			status: "SNAPSHOT_CAPTURED",
			domSnippet,
			diagnosticsJson,
			installHashes: [],
			updatedAt: new Date(),
		})
		.where(
			and(
				eq(reportedIssues.fingerprint, snapshot.fingerprint),
				eq(reportedIssues.platform, snapshot.platform),
				eq(reportedIssues.routePattern, snapshot.routePattern),
				eq(reportedIssues.selectorVersion, snapshot.selectorVersion),
				eq(reportedIssues.status, "SNAPSHOT_REQUESTED"),
			),
		)
		.returning({ fingerprint: reportedIssues.fingerprint });
	if (!captured) {
		const [existing] = await db
			.select({
				status: reportedIssues.status,
				issueNumber: reportedIssues.issueNumber,
			})
			.from(reportedIssues)
			.where(eq(reportedIssues.fingerprint, snapshot.fingerprint))
			.limit(1);
		if (
			existing?.status === "RESOLVED" ||
			(existing?.status === "SNAPSHOT_CAPTURED" && existing.issueNumber > 0)
		) {
			markSnapshotHandled(snapshot.fingerprint);
			return { captured: false };
		}
		if (existing?.status !== "SNAPSHOT_CAPTURED") {
			return { captured: false };
		}
	}

	const githubIssue = await createSnapshotGithubIssue(snapshot);
	const [linked] = await db
		.update(reportedIssues)
		.set({
			issueNumber: githubIssue.issueNumber,
			issueUrl: githubIssue.issueUrl,
			updatedAt: new Date(),
		})
		.where(
			and(
				eq(reportedIssues.fingerprint, snapshot.fingerprint),
				eq(reportedIssues.status, "SNAPSHOT_CAPTURED"),
			),
		)
		.returning({ fingerprint: reportedIssues.fingerprint });
	if (!linked) {
		throw new Error("Unable to attach the self-heal issue to its fingerprint.");
	}
	markSnapshotHandled(snapshot.fingerprint);

	try {
		const notified = await sendTelegramMessage(
			`Daam extractor issue captured: ${snapshot.fingerprint}\n${githubIssue.issueUrl}`,
		);
		if (notified) {
			await db
				.update(reportedIssues)
				.set({ telegramNotifiedAt: new Date(), updatedAt: new Date() })
				.where(eq(reportedIssues.fingerprint, snapshot.fingerprint));
		}
	} catch {
		logger.selfHealIntegrationFailed("telegram-captured");
	}
	return { captured: true, issueUrl: githubIssue.issueUrl };
}

export function validateSnapshotPrivacy(snapshot: SelfHealSnapshotRequest): boolean {
	return !findObviousPii(
		[
			snapshot.missedCardsHtml,
			snapshot.domSnippetHtml ?? "",
			JSON.stringify(snapshot.selectorHitCounts),
		].join("\n"),
	);
}
