import { SelfHealSnapshotRequestSchema } from "@daam/contracts";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pgDialect = new PgDialect();

function serializeClause(clause: unknown): { sql: string; params: unknown[]; text: string } {
	if (!clause) return { sql: "", params: [], text: "" };
	try {
		const q = pgDialect.sqlToQuery(clause as Parameters<PgDialect["sqlToQuery"]>[0]);
		return { sql: q.sql, params: q.params, text: `${q.sql} ${JSON.stringify(q.params)}` };
	} catch {
		return { sql: "", params: [], text: "" };
	}
}

type IssueRow = {
	id: number;
	fingerprint: string;
	platform: string;
	routePattern: string;
	selectorVersion: string;
	errorType: string;
	status: "DETECTED" | "SNAPSHOT_REQUESTED" | "SNAPSHOT_CAPTURED" | "RESOLVED";
	installHashes: string[];
	snapshotRequestedAt: Date | null;
	domSnippet: string | null;
	diagnosticsJson: Record<string, unknown> | null;
	issueNumber: number;
	issueUrl: string;
	hitCount: number;
	resolvedAt: Date | null;
	telegramNotifiedAt: Date | null;
	updatedAt: Date;
};

const { state, mockDb, fetchMock, loggerMock } = vi.hoisted(() => {
	const store = new Map<string, IssueRow>();
	let nextId = 1;

	const db = {
		insert: () => ({
			values: (vals: Partial<IssueRow>) => ({
				onConflictDoUpdate: ({ set }: { set: Record<string, unknown> }) => ({
					returning: async () => {
						const fp = String(vals.fingerprint);
						let row = store.get(fp);
						if (!row) {
							row = {
								id: nextId++,
								fingerprint: fp,
								platform: String(vals.platform),
								routePattern: String(vals.routePattern),
								selectorVersion: String(vals.selectorVersion),
								errorType: String(vals.errorType),
								status: "DETECTED",
								installHashes: (vals.installHashes as string[]) ?? [],
								snapshotRequestedAt: null,
								domSnippet: null,
								diagnosticsJson: null,
								issueNumber: 0,
								issueUrl: "",
								hitCount: 1,
								resolvedAt: null,
								telegramNotifiedAt: null,
								updatedAt: new Date(),
							};
							store.set(fp, row);
						} else {
							row.hitCount += 1;
							if ("installHashes" in set && row.status === "DETECTED" && set.installHashes) {
								const q = pgDialect.sqlToQuery(
									set.installHashes as Parameters<PgDialect["sqlToQuery"]>[0],
								);
								const hashParam = q.params.find(
									(p): p is string => typeof p === "string" && p.startsWith('["'),
								);
								const hashCandidate = hashParam
									? (JSON.parse(hashParam) as string[])[0]
									: undefined;
								if (hashCandidate && !row.installHashes.includes(hashCandidate)) {
									row.installHashes.push(hashCandidate);
								}
							}
						}
						return [{ id: row.id }];
					},
				}),
			}),
		}),
		update: () => ({
			set: (vals: Record<string, unknown>) => ({
				where: (whereClause: unknown) => {
					const { text: clauseText, params } = serializeClause(whereClause);
					const executeUpdate = (): IssueRow[] => {
						const matched: IssueRow[] = [];
						for (const row of store.values()) {
							if (vals.status === "SNAPSHOT_REQUESTED") {
								if (
									clauseText.includes(row.fingerprint) &&
									row.status === "DETECTED" &&
									row.installHashes.length >= 2
								) {
									row.status = "SNAPSHOT_REQUESTED";
									row.snapshotRequestedAt = vals.snapshotRequestedAt as Date;
									row.installHashes = [];
									matched.push(row);
								}
							} else if (
								"snapshotRequestedAt" in vals &&
								!("status" in vals) &&
								clauseText.includes(row.fingerprint)
							) {
								// Stale snapshotRequestedAt refresh
								const staleCutoffRaw = params.find(
									(p): p is Date | string =>
										p instanceof Date ||
										(typeof p === "string" && /^\d{4}-\d{2}-\d{2}T/.test(p)),
								);
								const staleCutoff =
									staleCutoffRaw instanceof Date
										? staleCutoffRaw
										: staleCutoffRaw
											? new Date(staleCutoffRaw)
											: null;
								if (
									row.status === "SNAPSHOT_REQUESTED" &&
									row.snapshotRequestedAt &&
									staleCutoff &&
									row.snapshotRequestedAt.getTime() < staleCutoff.getTime()
								) {
									row.snapshotRequestedAt = vals.snapshotRequestedAt as Date;
									matched.push(row);
								}
							} else if (vals.status === "SNAPSHOT_CAPTURED") {
								if (
									clauseText.includes(row.fingerprint) &&
									row.status === "SNAPSHOT_REQUESTED"
								) {
									row.status = "SNAPSHOT_CAPTURED";
									row.domSnippet = String(vals.domSnippet ?? "");
									row.diagnosticsJson =
										(vals.diagnosticsJson as Record<string, unknown>) ?? null;
									row.installHashes = [];
									matched.push(row);
								}
							} else if ("issueNumber" in vals && "issueUrl" in vals) {
								if (
									clauseText.includes(row.fingerprint) &&
									row.status === "SNAPSHOT_CAPTURED"
								) {
									row.issueNumber = Number(vals.issueNumber);
									row.issueUrl = String(vals.issueUrl);
									matched.push(row);
								}
							} else if (vals.status === "RESOLVED") {
								if (
									row.status === "SNAPSHOT_REQUESTED" ||
									row.status === "SNAPSHOT_CAPTURED"
								) {
									row.status = "RESOLVED";
									row.domSnippet = null;
									row.installHashes = [];
									row.resolvedAt = vals.resolvedAt as Date;
									matched.push(row);
								}
							} else if ("telegramNotifiedAt" in vals) {
								if (clauseText.includes(row.fingerprint)) {
									row.telegramNotifiedAt = vals.telegramNotifiedAt as Date;
									matched.push(row);
								}
							}
						}
						return matched;
					};
					return {
						returning: async () => executeUpdate(),
					};
				},
			}),
		}),
		select: () => ({
			from: () => ({
				where: (whereClause: unknown) => {
					const { text: clauseText } = serializeClause(whereClause);
					const rows = [...store.values()].filter(
						(row) =>
							clauseText.includes(row.fingerprint) ||
							(clauseText.includes(row.platform) &&
								(!row.routePattern || clauseText.includes(row.routePattern))),
					);
					return Object.assign(Promise.resolve(rows), {
						limit: async (n: number) => rows.slice(0, n),
					});
				},
			}),
		}),
	};

	return {
		state: store,
		mockDb: db,
		fetchMock: vi.fn(),
		loggerMock: {
			selfHealIntegrationFailed: vi.fn(),
			selfHealTelemetryFailed: vi.fn(),
		},
	};
});

vi.mock("@/src/db", () => ({ db: mockDb }));
vi.mock("@/src/logger", () => ({ logger: loggerMock }));

import {
	captureSelfHealSnapshot,
	processBatchTelemetry,
	validateSnapshotPrivacy,
} from "../src/services/selfHeal";

const baseTelemetry = (routePattern: string, selectorVersion: string, validItems = 0) => ({
	routePattern,
	uniqueAsins: 10,
	cardsMatched: validItems,
	validItems,
	selectorVersion,
});

describe("selfHeal state machine", () => {
	beforeEach(() => {
		state.clear();
		vi.clearAllMocks();
		process.env.SELF_HEAL_MIN_INSTALLS = "2";
		process.env.GITHUB_ISSUES_TOKEN = "ghp_test_token";
		process.env.GITHUB_REPO = "ZNAXNOR/Daam";
		delete process.env.TELEGRAM_BOT_TOKEN;
		delete process.env.TELEGRAM_CHAT_ID;
		vi.stubGlobal("fetch", fetchMock);
		fetchMock.mockResolvedValue({
			ok: true,
			json: async () => ({
				number: 101,
				html_url: "https://github.com/ZNAXNOR/Daam/issues/101",
			}),
		});
	});

	it("stays DETECTED below threshold and does not request a snapshot", async () => {
		const res = await processBatchTelemetry("amazon_in", baseTelemetry("/deals", "2026.12.1"), "install-a");
		expect(res).toBeUndefined();
		const fp = "amazon_in:/deals:ZERO_EXTRACTION:v2026.12.1";
		expect(state.get(fp)?.status).toBe("DETECTED");
		expect(state.get(fp)?.installHashes).toHaveLength(1);
	});

	it("does not prematurely promote when the same install ID reports repeatedly", async () => {
		const telemetry = baseTelemetry("/gp/bestsellers", "2026.12.1");
		const fp = "amazon_in:/gp/bestsellers:ZERO_EXTRACTION:v2026.12.1";

		expect(await processBatchTelemetry("amazon_in", telemetry, "same-install")).toBeUndefined();
		expect(await processBatchTelemetry("amazon_in", telemetry, "same-install")).toBeUndefined();
		expect(await processBatchTelemetry("amazon_in", telemetry, "same-install")).toBeUndefined();

		expect(state.get(fp)?.status).toBe("DETECTED");
		expect(state.get(fp)?.hitCount).toBe(3);
		expect(state.get(fp)?.installHashes).toHaveLength(1);
	});

	it("promotes DETECTED -> SNAPSHOT_REQUESTED on reaching threshold", async () => {
		const telemetry = baseTelemetry("/s", "2026.12.1");
		const fp = "amazon_in:/s:ZERO_EXTRACTION:v2026.12.1";

		expect(await processBatchTelemetry("amazon_in", telemetry, "install-1")).toBeUndefined();
		const promoted = await processBatchTelemetry("amazon_in", telemetry, "install-2");

		expect(promoted).toEqual({
			fingerprint: fp,
			platform: "amazon_in",
			routePattern: "/s",
		});
		expect(state.get(fp)?.status).toBe("SNAPSHOT_REQUESTED");
		expect(state.get(fp)?.installHashes).toEqual([]);
	});

	it("refreshes stale snapshotRequestedAt (>2h old) so another install can fulfill capture", async () => {
		const telemetry = baseTelemetry("/deals", "2026.12.3");
		const fp = "amazon_in:/deals:ZERO_EXTRACTION:v2026.12.3";

		await processBatchTelemetry("amazon_in", telemetry, "install-1");
		await processBatchTelemetry("amazon_in", telemetry, "install-2");
		expect(state.get(fp)?.status).toBe("SNAPSHOT_REQUESTED");

		// Not stale yet -> returns undefined
		expect(await processBatchTelemetry("amazon_in", telemetry, "install-3")).toBeUndefined();

		// Backdate snapshotRequestedAt by 3 hours
		const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000);
		state.get(fp)!.snapshotRequestedAt = threeHoursAgo;

		const refreshed = await processBatchTelemetry("amazon_in", telemetry, "install-3");
		expect(refreshed).toEqual({
			fingerprint: fp,
			platform: "amazon_in",
			routePattern: "/deals",
		});
		expect(state.get(fp)!.snapshotRequestedAt!.getTime()).toBeGreaterThan(threeHoursAgo.getTime());
	});

	it("transitions SNAPSHOT_REQUESTED -> SNAPSHOT_CAPTURED and rejects PII or oversized HTML", async () => {
		const telemetry = baseTelemetry("/s", "2026.12.4");
		const fp = "amazon_in:/s:ZERO_EXTRACTION:v2026.12.4";
		await processBatchTelemetry("amazon_in", telemetry, "install-1");
		await processBatchTelemetry("amazon_in", telemetry, "install-2");

		// PII rejection
		const piiSnapshot = {
			fingerprint: fp,
			platform: "amazon_in" as const,
			routePattern: "/s",
			selectorVersion: "2026.12.4",
			metrics: telemetry,
			selectorHitCounts: { "amazon_in.search.card: .s-result-item": 0 },
			missedCardsHtml: "<div>Hello, Omkar - user@example.com</div>",
			domSnippetHtml: "<div class='s-main-slot'></div>",
			truncated: false,
		};
		expect(validateSnapshotPrivacy(piiSnapshot)).toBe(false);
		await expect(captureSelfHealSnapshot(piiSnapshot)).rejects.toThrow(/privacy guard/i);
		expect(state.get(fp)?.status).toBe("SNAPSHOT_REQUESTED");

		// Oversized HTML rejection at schema boundary (> 150 KB)
		const oversized = SelfHealSnapshotRequestSchema.safeParse({
			...piiSnapshot,
			missedCardsHtml: "x".repeat(150 * 1024 + 1),
		});
		expect(oversized.success).toBe(false);

		// Valid capture
		const capture = await captureSelfHealSnapshot({
			...piiSnapshot,
			missedCardsHtml: "<div class='s-result-item'></div>",
		});
		expect(capture).toEqual({
			captured: true,
			issueUrl: "https://github.com/ZNAXNOR/Daam/issues/101",
		});
		expect(state.get(fp)?.status).toBe("SNAPSHOT_CAPTURED");
	});

	it("ignores duplicate snapshot uploads when already SNAPSHOT_CAPTURED or RESOLVED", async () => {
		const telemetry = baseTelemetry("/s", "2026.12.5");
		const fp = "amazon_in:/s:ZERO_EXTRACTION:v2026.12.5";

		// Pre-seed as already SNAPSHOT_CAPTURED with an issueNumber (simulates fresh process)
		state.set(fp, {
			id: 99,
			fingerprint: fp,
			platform: "amazon_in",
			routePattern: "/s",
			selectorVersion: "2026.12.5",
			errorType: "ZERO_EXTRACTION",
			status: "SNAPSHOT_CAPTURED",
			installHashes: [],
			snapshotRequestedAt: new Date(),
			domSnippet: "<div>existing</div>",
			diagnosticsJson: {},
			issueNumber: 55,
			issueUrl: "https://github.com/ZNAXNOR/Daam/issues/55",
			hitCount: 5,
			resolvedAt: null,
			telegramNotifiedAt: null,
			updatedAt: new Date(),
		});

		const dupResult = await captureSelfHealSnapshot({
			fingerprint: fp,
			platform: "amazon_in",
			routePattern: "/s",
			selectorVersion: "2026.12.5",
			metrics: telemetry,
			selectorHitCounts: {},
			missedCardsHtml: "<div>new</div>",
			domSnippetHtml: "",
			truncated: false,
		});
		expect(dupResult).toEqual({ captured: false });
		expect(state.get(fp)?.domSnippet).toBe("<div>existing</div>");
		expect(fetchMock).not.toHaveBeenCalled();

		// Also verify RESOLVED state ignores uploads
		const fpResolved = "amazon_in:/s:ZERO_EXTRACTION:v2026.12.6";
		state.set(fpResolved, {
			...state.get(fp)!,
			id: 100,
			fingerprint: fpResolved,
			selectorVersion: "2026.12.6",
			status: "RESOLVED",
			domSnippet: null,
		});
		const resolvedDup = await captureSelfHealSnapshot({
			fingerprint: fpResolved,
			platform: "amazon_in",
			routePattern: "/s",
			selectorVersion: "2026.12.6",
			metrics: telemetry,
			selectorHitCounts: {},
			missedCardsHtml: "<div>new</div>",
			domSnippetHtml: "",
			truncated: false,
		});
		expect(resolvedDup).toEqual({ captured: false });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("resolves older-version issues on healthy recovery telemetry, clears PII fields, and handles notifications", async () => {
		const telemetryV1 = baseTelemetry("/s", "2026.12.7", 0);
		const fp = "amazon_in:/s:ZERO_EXTRACTION:v2026.12.7";

		await processBatchTelemetry("amazon_in", telemetryV1, "install-1");
		await processBatchTelemetry("amazon_in", telemetryV1, "install-2");
		await captureSelfHealSnapshot({
			fingerprint: fp,
			platform: "amazon_in",
			routePattern: "/s",
			selectorVersion: "2026.12.7",
			metrics: telemetryV1,
			selectorHitCounts: {},
			missedCardsHtml: "<div class='s-result-item'></div>",
			domSnippetHtml: "<div class='s-main-slot'></div>",
			truncated: false,
		});
		expect(state.get(fp)?.status).toBe("SNAPSHOT_CAPTURED");

		// Simulate Telegram failing while GitHub succeeds during resolution
		process.env.TELEGRAM_BOT_TOKEN = "tg_test_token";
		process.env.TELEGRAM_CHAT_ID = "12345";
		fetchMock.mockImplementation(async (url: string) => {
			if (url.includes("api.telegram.org")) {
				return { ok: false, status: 500 };
			}
			return { ok: true, json: async () => ({}) };
		});

		const healthyV2 = baseTelemetry("/s", "2026.12.8", 9);
		await processBatchTelemetry("amazon_in", healthyV2, "install-1");
		await processBatchTelemetry("amazon_in", healthyV2, "install-2");

		expect(state.get(fp)?.status).toBe("RESOLVED");
		expect(state.get(fp)?.domSnippet).toBeNull();
		expect(state.get(fp)?.installHashes).toEqual([]);
		expect(state.get(fp)?.resolvedAt).toBeInstanceOf(Date);
		expect(loggerMock.selfHealIntegrationFailed).toHaveBeenCalledWith("telegram-resolve");
	});
});
