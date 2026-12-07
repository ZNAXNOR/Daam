import type { ProductIngestItem, StorePlatform } from "@daam/contracts";

export interface BatchIngestMessage {
	type: "INGEST_BATCH";
	platform: StorePlatform;
	items: ProductIngestItem[];
}

export type DaamRuntimeMessage = BatchIngestMessage;
