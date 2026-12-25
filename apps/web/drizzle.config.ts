import path from "node:path";
import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: path.resolve(__dirname, "../../.env") });

const databaseUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!databaseUrl) {
	throw new Error("DIRECT_URL or DATABASE_URL is required to run Drizzle Kit.");
}

export default defineConfig({
	out: "./drizzle",
	schema: "./src/db/schema.ts",
	schemaFilter: ["public"],
	dialect: "postgresql",
	dbCredentials: {
		url: databaseUrl,
	},
});
