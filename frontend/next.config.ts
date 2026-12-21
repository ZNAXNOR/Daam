import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const configDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  turbopack: {
    // Scope Turbopack root to /frontend so the parent repo lockfile does not confuse resolution.
    root: configDir,
  },
  images: {
    // Allow external retailer product image URLs without hardcoding every store domain.
    unoptimized: true,
  },
};

export default nextConfig;

