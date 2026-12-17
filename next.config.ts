import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NextConfig } from 'next';

const { version } = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version: string };

/**
 * Static export (decision D7): every route is prerendered or a static shell that reads `?id=`,
 * so the build runs on any static host and works offline once the service worker has installed.
 * Security headers cannot be set from here in export mode; see docs/deployment.md.
 */
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  reactStrictMode: true,
  typedRoutes: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
  },
  experimental: {
    optimizePackageImports: ['radix-ui', 'date-fns'],
  },
};

export default nextConfig;
