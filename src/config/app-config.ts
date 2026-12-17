import type { AppConfig } from './types';

/** Application-wide constants (Blueprint §7, §13.8, §6.6, §1.7). */
export const APP_CONFIG: AppConfig = {
  appName: 'Institutional Liquidity Academy',
  appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? '0.0.0-dev',
  defaultSessionProfileId: 'new-york',
  defaultInstrument: 'EURUSD',
  /** Shared cap of the scenario and analysis caches, evicted least-recently-used. */
  cacheMaxBytes: 150 * 1024 * 1024,
  minSampleForRates: 30,
  replaySnapshotEvery: 200,
  diagnosticsBufferSize: 1000,
  flags: {
    'simulator-challenges': false,
    'playbook-scanner': false,
    'dataset-import': false,
    'custom-paths': false,
    'pattern-search': false,
  },
};

export const APP_SHORT_NAME = 'ILA';

/**
 * The public origin the site is deployed at (NEXT_PUBLIC_SITE_URL at build time, no trailing slash), or null.
 * Only the sitemap and robots.txt need it; without it the sitemap is empty rather than wrong.
 */
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '');
export const SITE_URL: string | null = siteUrl === undefined || siteUrl === '' ? null : siteUrl;
export const APP_DESCRIPTION =
  'Learn ICT and Smart Money Concepts liquidity models with generated markets, replay, simulation and a trading journal. Everything stays on your device.';

/** Days after which a tombstoned record is purged (Blueprint §7, record conventions). */
export const TOMBSTONE_RETENTION_DAYS = 30;
