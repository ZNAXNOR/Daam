import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join, resolve, sep } from "node:path";
import type { Plugin, ViteDevServer } from "vite";

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const ISSUE_ID_PATTERN = /^[a-z0-9_-]{1,100}$/;
const BASE_PATH = "/__daam_dev";

interface SnapshotMiddlewareOptions {
	snapshotRoot: string;
	token: string;
}

interface SnapshotRequest {
	issueId: string;
	sessionId: string;
	meta: Record<string, unknown>;
	diagnostics: Record<string, unknown>;
	domPrunedHtml: string;
	missedCardsHtml: string;
}

interface ResolveRequest {
	issueId: string;
	sessionId: string;
}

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

function isSafeIssueId(value: unknown): value is string {
	return typeof value === "string" && ISSUE_ID_PATTERN.test(value);
}

function isSnapshotRequest(value: unknown): value is SnapshotRequest {
	return (
		isRecord(value) &&
		isSafeIssueId(value.issueId) &&
		typeof value.sessionId === "string" &&
		isRecord(value.meta) &&
		value.meta.issueId === value.issueId &&
		value.meta.sessionId === value.sessionId &&
		typeof value.meta.url === "string" &&
		isRecord(value.diagnostics) &&
		typeof value.domPrunedHtml === "string" &&
		typeof value.missedCardsHtml === "string"
	);
}

function isResolveRequest(value: unknown): value is ResolveRequest {
	return (
		isRecord(value) &&
		isSafeIssueId(value.issueId) &&
		typeof value.sessionId === "string"
	);
}

function getIssueDirectory(snapshotRoot: string, issueId: string): string {
	if (!isSafeIssueId(issueId)) {
		throw new RequestError("issueId contains unsupported characters.", 400);
	}
	const root = resolve(snapshotRoot);
	const directory = resolve(root, issueId);
	if (!directory.startsWith(`${root}${sep}`)) {
		throw new RequestError("issueId is outside the snapshot directory.", 400);
	}
	return directory;
}

function writeJson(
	response: ServerResponse,
	statusCode: number,
	value: Record<string, unknown>,
): void {
	response.statusCode = statusCode;
	response.setHeader("Content-Type", "application/json; charset=utf-8");
	response.end(JSON.stringify(value));
}

async function readJsonBody(
	request: IncomingMessage,
): Promise<unknown> {
	const contentLength = Number(request.headers["content-length"]);
	if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
		throw new RequestError("Request body exceeds the 2 MB limit.", 413);
	}
	const chunks: Buffer[] = [];
	let totalBytes = 0;
	for await (const chunk of request) {
		const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		totalBytes += buffer.byteLength;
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

function writeSnapshot(snapshotRoot: string, snapshot: SnapshotRequest): void {
	const directory = getIssueDirectory(snapshotRoot, snapshot.issueId);
	mkdirSync(directory, { recursive: true });
	writeFileSync(join(directory, "meta.json"), `${JSON.stringify(snapshot.meta, null, 2)}\n`);
	writeFileSync(
		join(directory, "diagnostics.json"),
		`${JSON.stringify(snapshot.diagnostics, null, 2)}\n`,
	);
	writeFileSync(join(directory, "dom-pruned.html"), snapshot.domPrunedHtml);
	writeFileSync(join(directory, "missed-cards.html"), snapshot.missedCardsHtml);
	writeFileSync(
		join(directory, "prompt.md"),
		[
			"# Amazon.in extraction failure",
			"",
			`Issue: \`${snapshot.issueId}\``,
			`Failure reason: ${String(snapshot.meta.failureReason ?? "").replace(/\s+/g, " ")}`,
			"",
			"Inspect `diagnostics.json`, `missed-cards.html`, and `dom-pruned.html` to identify the selector or extractor issue.",
			"",
		].join("\n"),
	);
}

export function snapshotMiddleware({
	snapshotRoot,
	token,
}: SnapshotMiddlewareOptions): Plugin {
	return {
		name: "daam-dev-snapshot-middleware",
		apply: "serve",
		configureServer(server) {
			server.middlewares.use((request, response, next) => {
				const requestUrl = new URL(request.url ?? "/", "http://127.0.0.1");
				if (!requestUrl.pathname.startsWith(`${BASE_PATH}/`)) {
					next();
					return;
				}

				if (!isLoopbackAddress(request.socket.remoteAddress)) {
					writeJson(response, 403, { error: "Loopback connections only." });
					return;
				}

				const origin = request.headers.origin;
				if (!isAllowedOrigin(origin)) {
					writeJson(response, 403, { error: "Origin is not allowed." });
					return;
				}
				response.setHeader("Vary", "Origin");
				if (origin) {
					response.setHeader("Access-Control-Allow-Origin", origin);
				}
				response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
				response.setHeader(
					"Access-Control-Allow-Headers",
					"Content-Type, X-Daam-Dev-Token",
				);

				if (request.method === "OPTIONS") {
					response.statusCode = 204;
					response.end();
					return;
				}

				if (
					request.method === "GET" &&
					requestUrl.pathname === `${BASE_PATH}/health`
				) {
					writeJson(response, 200, { ok: true });
					return;
				}

				if (
					request.method !== "POST" ||
					(requestUrl.pathname !== `${BASE_PATH}/snapshot` &&
						requestUrl.pathname !== `${BASE_PATH}/resolve`)
				) {
					writeJson(response, 404, { error: "Not found." });
					return;
				}

				if (request.headers["x-daam-dev-token"] !== token) {
					writeJson(response, 403, { error: "Invalid dev snapshot token." });
					return;
				}

				void (async () => {
					const body = await readJsonBody(request);
					if (requestUrl.pathname === `${BASE_PATH}/snapshot`) {
						if (!isSnapshotRequest(body)) {
							throw new RequestError("Snapshot payload is invalid.", 400);
						}
						writeSnapshot(snapshotRoot, body);
						writeJson(response, 201, { ok: true, issueId: body.issueId });
						return;
					}
					if (!isResolveRequest(body)) {
						throw new RequestError("Resolve payload is invalid.", 400);
					}
					const directory = getIssueDirectory(snapshotRoot, body.issueId);
					if (existsSync(directory)) {
						rmSync(directory, { recursive: true, force: true });
					}
					writeJson(response, 200, { ok: true, issueId: body.issueId });
				})().catch((error: unknown) => {
					if (error instanceof RequestError) {
						writeJson(response, error.statusCode, { error: error.message });
						return;
					}
					writeJson(response, 500, { error: "Snapshot request failed." });
					console.error("[Daam snapshot] Dev middleware request failed.", error);
				});
			});
		},
	};
}
