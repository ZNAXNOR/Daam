import { NextResponse, type NextRequest } from "next/server";
import { getNeonAuth, isNeonAuthConfigured } from "@/src/lib/auth/server";

const PROTECTED_PREFIXES: readonly string[] = ["/profile", "/data", "/cart"];

export function proxy(request: NextRequest) {
	if (!isNeonAuthConfigured()) {
		return NextResponse.next();
	}

	const hasVerifier = request.nextUrl.searchParams.has("neon_auth_session_verifier");
	const { pathname } = request.nextUrl;
	const isProtected = PROTECTED_PREFIXES.some(
		(prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
	);

	if (!hasVerifier && !isProtected) {
		return NextResponse.next();
	}

	return getNeonAuth().middleware({ loginUrl: "/auth/sign-in" })(request);
}

export const config = {
	matcher: [
		"/((?!api/|_next/static|_next/image|favicon\\.ico|icon\\.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
	],
};
