/** @type {import('next').NextConfig} */
import path from "node:path";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(path.resolve(process.cwd(), "../.."));

const nextConfig = {
	output: "standalone",
	transpilePackages: ["@daam/contracts"],
	images: {
		// Allow external retailer product image URLs without hardcoding every store domain.
		unoptimized: true,
	},
};

export default nextConfig;
