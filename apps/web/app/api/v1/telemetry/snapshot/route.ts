import {
	INSTALL_ID_HEADER,
	InstallIdSchema,
	normalizeRoutePattern,
	SelfHealSnapshotRequestSchema,
} from "@daam/contracts";
import { isRateLimited } from "@/src/api/rateLimiter";
import {
	captureSelfHealSnapshot,
	isSnapshotHandled,
	validateSnapshotPrivacy,
} from "@/src/services/selfHeal";
import { logger } from "@/src/logger";

const MAX_BODY_BYTES = 200 * 1024;
const RESPONSE_HEADERS = { "Cache-Control": "no-store" };

async function readCappedBody(
	request: Request,
): Promise<{ body: string; tooLarge: false } | { body: ""; tooLarge: true } | null> {
	const contentLength = request.headers.get("content-length");
	if (contentLength !== null) {
		const parsedLength = Number(contentLength);
		if (!Number.isSafeInteger(parsedLength) || parsedLength < 0) {
			return null;
		}
		if (parsedLength > MAX_BODY_BYTES) {
			return { body: "", tooLarge: true };
		}
	}
	if (!request.body) {
		return { body: "", tooLarge: false };
	}

	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let totalBytes = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done) {
			break;
		}
		totalBytes += value.byteLength;
		if (totalBytes > MAX_BODY_BYTES) {
			await reader.cancel();
			return { body: "", tooLarge: true };
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(totalBytes);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return { body: new TextDecoder().decode(bytes), tooLarge: false };
}

export async function POST(request: Request): Promise<Response> {
	const installId = InstallIdSchema.safeParse(request.headers.get(INSTALL_ID_HEADER));
	if (!installId.success) {
		return Response.json(
			{ error: "A valid install ID is required." },
			{ status: 400, headers: RESPONSE_HEADERS },
		);
	}
	if (
		isRateLimited(request, {
			scope: "snapshot",
			maxRequests: 10,
			maxIpRequests: 50,
		})
	) {
		return Response.json(
			{ error: "Too many snapshot requests." },
			{ status: 429, headers: RESPONSE_HEADERS },
		);
	}

	let body: string;
	try {
		const read = await readCappedBody(request);
		if (!read) {
			return Response.json(
				{ error: "Invalid Content-Length." },
				{ status: 400, headers: RESPONSE_HEADERS },
			);
		}
		if (read.tooLarge) {
			return Response.json(
				{ error: "Snapshot request exceeds 200 KB." },
				{ status: 413, headers: RESPONSE_HEADERS },
			);
		}
		body = read.body;
	} catch {
		return Response.json(
			{ error: "Unable to read snapshot request." },
			{ status: 400, headers: RESPONSE_HEADERS },
		);
	}

	let parsedBody: unknown;
	try {
		parsedBody = JSON.parse(body);
	} catch {
		return Response.json(
			{ error: "Request body must be valid JSON." },
			{ status: 400, headers: RESPONSE_HEADERS },
		);
	}
	const parsed = SelfHealSnapshotRequestSchema.safeParse(parsedBody);
	if (!parsed.success) {
		return Response.json(
			{ error: "Snapshot request is invalid." },
			{ status: 422, headers: RESPONSE_HEADERS },
		);
	}

	const snapshot = parsed.data;
	if (
		normalizeRoutePattern(snapshot.platform, snapshot.routePattern) !== snapshot.routePattern ||
		snapshot.metrics.routePattern !== snapshot.routePattern ||
		snapshot.metrics.selectorVersion !== snapshot.selectorVersion
	) {
		return Response.json(
			{ error: "Snapshot route validation failed." },
			{ status: 422, headers: RESPONSE_HEADERS },
		);
	}
	if (isSnapshotHandled(snapshot.fingerprint)) {
		return new Response(null, { status: 204, headers: RESPONSE_HEADERS });
	}
	if (!validateSnapshotPrivacy(snapshot)) {
		return Response.json(
			{ error: "Snapshot failed privacy validation." },
			{ status: 422, headers: RESPONSE_HEADERS },
		);
	}

	try {
		const result = await captureSelfHealSnapshot(snapshot);
		if (!result.captured) {
			return new Response(null, { status: 204, headers: RESPONSE_HEADERS });
		}
		return Response.json(
			{ status: "captured", issueUrl: result.issueUrl },
			{ status: 201, headers: RESPONSE_HEADERS },
		);
	} catch {
		logger.selfHealSnapshotFailed();
		return Response.json(
			{ error: "Unable to capture self-heal snapshot." },
			{ status: 502, headers: RESPONSE_HEADERS },
		);
	}
}
