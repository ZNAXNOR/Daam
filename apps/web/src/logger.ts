export const logger = {
	dbConnectionFailed(): void {
		console.error("[Daam] DB connection failed");
	},
	reportFailed(): void {
		console.error("[Daam] Extractor issue report failed");
	},
};
