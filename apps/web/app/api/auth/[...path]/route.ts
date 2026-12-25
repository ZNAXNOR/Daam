import { NextResponse, type NextRequest } from "next/server";
import { getNeonAuth, isNeonAuthConfigured } from "@/src/lib/auth/server";

interface AuthRouteContext {
	params: Promise<{ path: string[] }>;
}

async function handleAuthRequest(
	method: "GET" | "POST",
	request: NextRequest,
	context: AuthRouteContext,
) {
	const { path } = await context.params;

	// Defense-in-depth: never forward browser requests to Better Auth admin endpoints.
	if (path?.[0]?.toLowerCase() === "admin") {
		return NextResponse.json({ error: "Forbidden" }, { status: 403 });
	}

	if (!isNeonAuthConfigured()) {
		return NextResponse.json(
			{ error: "Neon Auth is not configured on this server." },
			{ status: 503 },
		);
	}

	const handler = getNeonAuth().handler();
	return handler[method](request, context);
}

export async function GET(request: NextRequest, context: AuthRouteContext) {
	return handleAuthRequest("GET", request, context);
}

export async function POST(request: NextRequest, context: AuthRouteContext) {
	return handleAuthRequest("POST", request, context);
}
