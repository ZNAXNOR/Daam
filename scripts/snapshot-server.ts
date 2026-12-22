import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join, resolve, sep } from "node:path";

// Deprecated: normal development runs the authenticated collector in WXT's Vite server.

interface SnapshotMeta {
	url: string;
	issueId: string;
	sessionId: string;
	pageType: string;
	failureReason: string;
	timestamp: number;
	viewport: {
		width: number;
		height: number;
	};
}

interface SnapshotError {
	message: string;
	stack?: string;
}

interface SnapshotItem {
	productId: string;
	title: string;
	dealPrice: number | null;
	imageUrl?: string | null;
}

interface SnapshotDiagnostics {
	selectorHitCounts: Record<string, number>;
	extractedCount: number;
	totalUniqueAsins: number;
	matchedCardCount: number;
	missingFieldsCount: number;
	truncated: boolean;
	sampleExtractedItems: SnapshotItem[];
	errors: SnapshotError[];
}

interface SnapshotRequest {
	issueId: string;
	sessionId: string;
	meta: SnapshotMeta;
	diagnostics: SnapshotDiagnostics;
	domPrunedHtml: string;
	missedCardsHtml: string;
}

interface ResolveRequest {
	issueId: string;
	sessionId: string;
}

type ApiResponse = { success: true; issueId: string } | { error: string };

const HOST = "127.0.0.1";
const PORT = 4567;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const SNAPSHOT_ROOT = resolve(process.cwd(), ".debug-snapshots");
const ISSUE_ID_PATTERN = /^[a-z0-9_-]{1,100}$/;

class RequestError extends Error {
	constructor(
		message: string,
		readonly statusCode: number,
	) {
		super(message);
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

function isSafeIssueId(value: unknown): value is string {
	return typeof value === "string" && ISSUE_ID_PATTERN.test(value);
}

function isLoopbackAddress(address: string | undefined): boolean {
	return (
		address === "127.0.0.1" ||
		address === "::1" ||
		address === "::ffff:127.0.0.1"
	);
}

function isAllowedOrigin(origin: string | undefined): boolean {
	if (!origin) {
		return true;
	}
	if (/^(?:chrome|moz)-extension:\/\/[a-z0-9-]+$/i.test(origin)) {
		return true;
	}
	try {
		const url = new URL(origin);
		return (
			url.protocol === "http:" &&
			(url.hostname === "127.0.0.1" || url.hostname === "localhost") &&
			url.origin === origin
		);
	} catch {
		return false;
	}
}

function isSnapshotMeta(value: unknown): value is SnapshotMeta {
	if (!isRecord(value) || !isRecord(value.viewport)) {
		return false;
	}
	return (
		isString(value.url) &&
		isString(value.issueId) &&
		isString(value.sessionId) &&
		isString(value.pageType) &&
		isString(value.failureReason) &&
		typeof value.timestamp === "number" &&
		Number.isFinite(value.timestamp) &&
		typeof value.viewport.width === "number" &&
		Number.isFinite(value.viewport.width) &&
		typeof value.viewport.height === "number" &&
		Number.isFinite(value.viewport.height)
	);
}

function isSnapshotDiagnostics(value: unknown): value is SnapshotDiagnostics {
	if (!isRecord(value) || !isRecord(value.selectorHitCounts)) {
		return false;
	}
	return (
		Object.values(value.selectorHitCounts).every(
			(count) => typeof count === "number" && Number.isFinite(count) && count >= 0,
		) &&
		typeof value.extractedCount === "number" &&
		Number.isFinite(value.extractedCount) &&
		typeof value.totalUniqueAsins === "number" &&
		Number.isFinite(value.totalUniqueAsins) &&
		typeof value.matchedCardCount === "number" &&
		Number.isFinite(value.matchedCardCount) &&
		typeof value.missingFieldsCount === "number" &&
		Number.isFinite(value.missingFieldsCount) &&
		typeof value.truncated === "boolean" &&
		Array.isArray(value.sampleExtractedItems) &&
		Array.isArray(value.errors) &&
		value.errors.every(
			(error) => isRecord(error) && isString(error.message) &&
				(error.stack === undefined || typeof error.stack === "string"),
		)
	);
}

function isSnapshotRequest(value: unknown): value is SnapshotRequest {
	return (
		isRecord(value) &&
		isSafeIssueId(value.issueId) &&
		isString(value.sessionId) &&
		isSnapshotMeta(value.meta) &&
		value.meta.issueId === value.issueId &&
		value.meta.sessionId === value.sessionId &&
		isSnapshotDiagnostics(value.diagnostics) &&
		typeof value.domPrunedHtml === "string" &&
		typeof value.missedCardsHtml === "string"
	);
}

function isResolveRequest(value: unknown): value is ResolveRequest {
	return (
		isRecord(value) &&
		isSafeIssueId(value.issueId) &&
		isString(value.sessionId)
	);
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
	const chunks: Buffer[] = [];
	let totalBytes = 0;
	for await (const chunk of request) {
		const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		totalBytes += buffer.length;
		if (totalBytes > MAX_BODY_BYTES) {
			throw new RequestError("Request body exceeds the 2 MB limit.", 413);
		}
		chunks.push(buffer);
	}
	try {
		return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
	} catch {
		throw new RequestError("Request body must be valid JSON.", 400);
	}
}

function writeJson(response: ServerResponse, statusCode: number, body: ApiResponse): void {
	response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
	response.end(JSON.stringify(body));
}

function setCorsHeaders(request: IncomingMessage, response: ServerResponse): boolean {
	const origin = request.headers.origin;
	if (!isAllowedOrigin(origin)) {
		return false;
	}
	response.setHeader("Vary", "Origin");
	if (origin) {
		response.setHeader("Access-Control-Allow-Origin", origin);
	}
	response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
	response.setHeader("Access-Control-Allow-Headers", "Content-Type");
	return true;
}

function getIssueDirectory(issueId: string): string {
	if (!isSafeIssueId(issueId)) {
		throw new RequestError("issueId contains unsupported characters.", 400);
	}
	const directory = resolve(SNAPSHOT_ROOT, issueId);
	if (!directory.startsWith(`${SNAPSHOT_ROOT}${sep}`)) {
		throw new RequestError("issueId is outside the snapshot directory.", 400);
	}
	return directory;
}

function createPrompt(snapshot: SnapshotRequest): string {
	return [
		"# Amazon.in extraction failure",
		"",
		`Issue: \`${snapshot.issueId}\``,
		`Failure reason: ${snapshot.meta.failureReason}`,
		"",
		"Inspect `diagnostics.json`, `missed-cards.html`, and `dom-pruned.html` to identify and fix the selector or extractor code responsible for this failure.",
		"",
	].join("\n");
}

function writeSnapshot(snapshot: SnapshotRequest): void {
	const directory = getIssueDirectory(snapshot.issueId);
	mkdirSync(directory, { recursive: true });
	writeFileSync(join(directory, "meta.json"), `${JSON.stringify(snapshot.meta, null, 2)}\n`);
	writeFileSync(
		join(directory, "diagnostics.json"),
		`${JSON.stringify(snapshot.diagnostics, null, 2)}\n`,
	);
	writeFileSync(join(directory, "dom-pruned.html"), snapshot.domPrunedHtml);
	writeFileSync(join(directory, "missed-cards.html"), snapshot.missedCardsHtml);
	writeFileSync(join(directory, "prompt.md"), createPrompt(snapshot));
}

async function handleRequest(
	request: IncomingMessage,
	response: ServerResponse,
): Promise<void> {
	if (!isLoopbackAddress(request.socket.remoteAddress)) {
		writeJson(response, 403, { error: "Loopback connections only." });
		return;
	}
	if (!setCorsHeaders(request, response)) {
		writeJson(response, 403, { error: "Origin is not allowed." });
		return;
	}
	if (request.method === "OPTIONS") {
		response.writeHead(204);
		response.end();
		return;
	}

	const requestUrl = new URL(request.url ?? "/", `http://${HOST}:${PORT}`);
	if (request.method === "GET" && requestUrl.pathname === "/health") {
		response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
		response.end("OK");
		return;
	}

	if (request.method !== "POST") {
		writeJson(response, 405, { error: "Method not allowed." });
		return;
	}
	const contentLength = Number(request.headers["content-length"]);
	if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
		writeJson(response, 413, { error: "Request body exceeds the 2 MB limit." });
		return;
	}

	try {
		const body = await readJsonBody(request);
		if (requestUrl.pathname === "/snapshot") {
			if (!isSnapshotRequest(body)) {
				throw new RequestError("Snapshot payload is invalid.", 400);
			}
			writeSnapshot(body);
			writeJson(response, 201, { success: true, issueId: body.issueId });
			return;
		}
		if (requestUrl.pathname === "/resolve") {
			if (!isResolveRequest(body)) {
				throw new RequestError("Resolve payload is invalid.", 400);
			}
			const directory = getIssueDirectory(body.issueId);
			if (existsSync(directory)) {
				rmSync(directory, { recursive: true, force: true });
				console.info(`[RESOLVED] Deleted snapshot: ${body.issueId}`);
			}
			writeJson(response, 200, { success: true, issueId: body.issueId });
			return;
		}
		writeJson(response, 404, { error: "Not found." });
	} catch (error) {
		if (error instanceof RequestError) {
			writeJson(response, error.statusCode, { error: error.message });
			return;
		}
		console.error("[snapshot-server] Request failed:", error);
		writeJson(response, 500, { error: "Snapshot request failed." });
	}
}

const server = createServer((request, response) => {
	void handleRequest(request, response);
});

server.listen(PORT, HOST, () => {
	console.info(`Snapshot collector listening on http://${HOST}:${PORT}`);
});

server.on("error", (error: Error) => {
	console.error("[snapshot-server] Server failed:", error);
	process.exitCode = 1;
});
