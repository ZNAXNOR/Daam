import type { BatchTelemetry, ProductIngestItem, StorePlatform } from "@daam/contracts";

export interface BatchIngestMessage {
	type: "INGEST_BATCH";
	batchId?: string;
	platform: StorePlatform;
	items: ProductIngestItem[];
	telemetry?: BatchTelemetry;
}

export type DaamRuntimeMessage = BatchIngestMessage;
