import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			"@daam/contracts": path.resolve(
				import.meta.dirname,
				"../../packages/contracts/src/index.ts",
			),
		},
	},
	test: {
		environment: "happy-dom",
		include: ["tests/**/*.test.ts"],
	},
});
