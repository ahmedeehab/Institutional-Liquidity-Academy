import { pageMetadata } from '@/config/page-metadata';
import { ProgressPage } from '@/features/progress/components/progress-page';
import { progressPageData } from '@/features/progress/server';

export const metadata = pageMetadata('progress');

export default function ProgressRoute() {
  return <ProgressPage data={progressPageData()} />;
}
