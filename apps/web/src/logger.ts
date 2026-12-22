export const logger = {
	dbConnectionFailed(): void {
		console.error("[Daam] DB connection failed");
	},
	reportFailed(): void {
		console.error("[Daam] Extractor issue report failed");
	},
	selfHealIntegrationFailed(integration: string): void {
		console.error(`[Daam] Self-heal ${integration} integration failed`);
	},
	selfHealTelemetryFailed(): void {
		console.error("[Daam] Self-heal telemetry processing failed");
	},
	selfHealSnapshotFailed(): void {
		console.error("[Daam] Self-heal snapshot processing failed");
	},
};
