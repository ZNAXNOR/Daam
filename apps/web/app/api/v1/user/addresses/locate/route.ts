import { NextResponse } from "next/server";
import { z } from "zod";
import { isRateLimited } from "@/src/api/rateLimiter";
import { getCurrentUser } from "@/src/lib/auth/server";
import { PINCODE_REGEX } from "@/src/lib/addresses";

const LocatePinSchema = z.object({
	lat: z.number().min(-90).max(90),
	lon: z.number().min(-180).max(180),
});

interface NominatimAddress {
	postcode?: string;
	city?: string;
	town?: string;
	village?: string;
	state_district?: string;
	county?: string;
	suburb?: string;
	neighbourhood?: string;
	road?: string;
}

interface NominatimResponse {
	address?: NominatimAddress;
}

export async function POST(request: Request) {
	if (
		isRateLimited(request, {
			scope: "address-locate",
			windowMs: 60 * 60 * 1000,
			maxRequests: 20,
			ipWindowMs: 60 * 60 * 1000,
			maxIpRequests: 40,
		})
	) {
		return NextResponse.json(
			{ error: "Too many location lookups. Please try again later." },
			{ status: 429 },
		);
	}

	const user = await getCurrentUser();
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	let rawBody: unknown;
	try {
		rawBody = await request.json();
	} catch {
		return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
	}

	const parsed = LocatePinSchema.safeParse(rawBody);
	if (!parsed.success) {
		return NextResponse.json(
			{ error: "Valid latitude and longitude coordinates are required." },
			{ status: 400 },
		);
	}

	const { lat, lon } = parsed.data;
	const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}&addressdetails=1`;

	let nominatimData: NominatimResponse;
	try {
		const res = await fetch(url, {
			headers: {
				"User-Agent": "DaamPriceIntelligence/1.0 (https://daam.shop)",
				Accept: "application/json",
			},
			signal: AbortSignal.timeout(6000),
		});
		if (!res.ok) {
			return NextResponse.json(
				{ error: "Location lookup service is temporarily unavailable." },
				{ status: 502 },
			);
		}
		nominatimData = (await res.json()) as NominatimResponse;
	} catch {
		return NextResponse.json(
			{ error: "Location lookup timed out. Please enter your PIN manually." },
			{ status: 504 },
		);
	}

	const addr = nominatimData.address;
	const rawPostcode = (addr?.postcode ?? "").replace(/\s+/g, "");
	if (!PINCODE_REGEX.test(rawPostcode)) {
		return NextResponse.json(
			{
				error:
					"Could not resolve an Indian 6-digit PIN code for this location. Please enter it manually.",
			},
			{ status: 422 },
		);
	}

	const city =
		addr?.city ||
		addr?.town ||
		addr?.village ||
		addr?.state_district ||
		addr?.county ||
		null;
	const addressLine =
		[addr?.suburb || addr?.neighbourhood, addr?.road].filter(Boolean).join(", ") ||
		null;

	return NextResponse.json({
		pincode: rawPostcode,
		city: city ? city.slice(0, 60) : null,
		addressLine: addressLine ? addressLine.slice(0, 160) : null,
	});
}
