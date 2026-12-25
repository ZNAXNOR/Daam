import { z } from "zod";

export * from "./catalog";
export * from "./product";
export * from "./platform";
export * from "./report";
export * from "./siteConfig";
export * from "./stats";
export * from "./telemetry";

export const INSTALL_ID_HEADER = "x-daam-install-id";
export const BATCH_ID_HEADER = "x-daam-batch-id";
export const InstallIdSchema = z.string().uuid();
