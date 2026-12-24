import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			"@": path.resolve(import.meta.dirname, "."),
			"@daam/contracts": path.resolve(
				import.meta.dirname,
				"../../packages/contracts/src/index.ts",
			),
			"@daam/site-configs": path.resolve(
				import.meta.dirname,
				"../../packages/site-configs/src/index.ts",
			),
		},
	},
	test: {
		include: ["tests/**/*.test.ts"],
	},
});
