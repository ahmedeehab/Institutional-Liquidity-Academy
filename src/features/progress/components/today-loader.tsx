'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/misc';

/** Home's "Today" panel, loaded after the page so the home page's own JavaScript stays small. */
export const TodayLoader = dynamic(() => import('./today-panel').then((module) => module.TodayPanel), {
  ssr: false,
  loading: () => <Skeleton className="h-48 w-full rounded-xl" />,
});
