import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { DrillList } from '@/features/practice/components/drill-list';

export const metadata = pageMetadata('drills');

export default function DrillsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Drills"
        description="Short pattern-recognition drills on generated charts. Each one is a Learning Lab run with fixed settings and a fresh market every time; your best score is kept."
        icon="drills"
      />
      <DrillList />
    </div>
  );
}
