import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/config/app-config';

export const dynamic = 'force-static';

/** Content pages may be indexed; personal pages hold no server data, so nothing needs hiding. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    ...(SITE_URL ? { sitemap: `${SITE_URL}/sitemap.xml` } : {}),
  };
}
