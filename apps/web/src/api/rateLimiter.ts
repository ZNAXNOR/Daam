const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 60;
const requestsByIp = new Map<string, number[]>();

export function isRateLimited(request: Request): boolean {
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
