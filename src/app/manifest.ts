import type { MetadataRoute } from 'next';
import { APP_CONFIG, APP_DESCRIPTION, APP_SHORT_NAME } from '@/config/app-config';
import { href } from '@/config/route-utils';
import { THEME_COLORS } from '@/lib/theme/display';

export const dynamic = 'force-static';

/** Web app manifest (Blueprint §20.2). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: APP_CONFIG.appName,
    short_name: APP_SHORT_NAME,
    description: APP_DESCRIPTION,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: THEME_COLORS.dark,
    theme_color: THEME_COLORS.dark,
    lang: 'en',
    dir: 'ltr',
    categories: ['education', 'finance'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    shortcuts: [
      {
        name: 'Resume learning',
        short_name: 'Learn',
        url: href('learn'),
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Review cards',
        short_name: 'Review',
        url: href('flashcardReview', undefined, { deck: 'all' }),
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Journal',
        short_name: 'Journal',
        url: href('journal'),
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Replay',
        short_name: 'Replay',
        url: href('replay'),
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}
