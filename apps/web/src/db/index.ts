import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { logger } from "../logger";
import * as schema from "./schema";

type DbInstance = NeonHttpDatabase<typeof schema>;

let cachedDb: DbInstance | null = null;

function getDb(): DbInstance {
	if (cachedDb) return cachedDb;

	const databaseUrl = process.env.DATABASE_URL;
	if (!databaseUrl) {
		logger.dbConnectionFailed();
		throw new Error("DATABASE_URL is required to initialize the Neon database connection.");
	}

	const sql = neon(databaseUrl);
	cachedDb = drizzle({
		client: sql,
		schema,
	});
	return cachedDb;
}

export const db: DbInstance = new Proxy({} as DbInstance, {
	get(_target, prop) {
		const instance = getDb();
		const value = Reflect.get(instance, prop, instance);
		return typeof value === "function" ? value.bind(instance) : value;
	},
	has(_target, prop) {
		return prop in getDb();
	},
	ownKeys() {
		return Reflect.ownKeys(getDb());
	},
	getOwnPropertyDescriptor(_target, prop) {
		return Reflect.getOwnPropertyDescriptor(getDb(), prop);
	},
});
