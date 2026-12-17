'use client';

/** Opens a drill: the lab player with the drill's settings and a fresh seed. */

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { EmptyState } from '@/components/common/empty-state';
import { href } from '@/config/route-utils';
import { drillById, drillQuery } from '../lib/drills';

export function DrillLaunch() {
  const params = useSearchParams();
  const router = useRouter();
  const drill = drillById(params.get('id'));

  useEffect(() => {
    if (drill)
      router.replace(href('labPlay', undefined, drillQuery(drill, 1 + Math.floor(Math.random() * 2_000_000_000))));
  }, [drill, router]);

  if (!drill)
    return (
      <EmptyState
        icon="drills"
        title="This drill does not exist"
        description="The link names a drill the academy does not have."
        action={{ label: 'All drills', href: href('drills') }}
      />
    );
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      Opening {drill.title}…
    </p>
  );
}
