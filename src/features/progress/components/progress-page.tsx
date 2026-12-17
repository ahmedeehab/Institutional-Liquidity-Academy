'use client';

/**
 * The progress page (Blueprint §16.3): the performance dashboard and, one tab each, topic mastery, quiz history,
 * pattern recognition, the simulator, the journal, weekly and monthly progress, and achievements. The view is in the
 * URL (`?view=`), so each can be linked to. Every number is computed in the browser from the profile's own records.
 */

import dynamic from 'next/dynamic';
import { useState, type ComponentType } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { href } from '@/config/route-utils';
import { useQuerySync } from '@/lib/hooks/use-query-sync';
import { useProgressModel, useProgressProfile } from '../hooks/use-progress';
import { VIEW_LABELS } from '../labels';
import { PROGRESS_VIEWS, type ProgressModel, type ProgressPageData, type ProgressView } from '../types';
import { ProgressOverview } from './overview';
import type * as Views from './views';

const loading = () => <Skeleton className="h-96 w-full rounded-xl" />;
type ViewProps = { model: ProgressModel };

// Only the overview ships with the page; the other views load together when the first of them is opened.
const view = (name: keyof typeof Views) =>
  dynamic(() => import('./views').then((module) => module[name] as ComponentType<ViewProps>), { ssr: false, loading });
const VIEWS: Record<Exclude<ProgressView, 'overview'>, ComponentType<ViewProps>> = {
  mastery: view('MasteryView'),
  practice: view('PracticeView'),
  recognition: view('RecognitionView'),
  simulator: view('SimulatorView'),
  journal: view('JournalView'),
  activity: view('ActivityView'),
  achievements: view('AchievementsView'),
};

const header = (
  <PageHeader
    icon="progress"
    title="Progress"
    description="Mastery by concept, quiz and lab history, simulator and journal statistics, streaks and achievements."
  />
);

export function ProgressPage({ data }: { data: ProgressPageData }) {
  const profile = useProgressProfile();
  if (profile.status === 'no-profile')
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState
          icon="progress"
          title="Create a profile to track your progress"
          description="Mastery, streaks and achievements are kept in your profile on this device."
          action={{ label: 'Create a profile', href: href('onboarding') }}
        />
      </div>
    );
  if (profile.status !== 'ready' || !profile.profileId)
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {header}
        <Skeleton className="h-10 w-full" />
        {loading()}
      </div>
    );
  return <ProgressContent key={profile.profileId} data={data} profile={profile} />;
}

function ProgressContent({
  data,
  profile,
}: {
  data: ProgressPageData;
  profile: ReturnType<typeof useProgressProfile>;
}) {
  const [view, setView] = useState<ProgressView>('overview');
  useQuerySync({ view: view === 'overview' ? '' : view }, (params) => {
    const requested = params.get('view');
    if ((PROGRESS_VIEWS as readonly string[]).includes(requested ?? '')) setView(requested as ProgressView);
  });
  const model = useProgressModel(data, profile);

  return (
    <div className="flex flex-col gap-6">
      {header}
      <Tabs value={view} onValueChange={(value) => setView(value as ProgressView)}>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <TabsList className="w-max">
            {PROGRESS_VIEWS.map((item) => (
              <TabsTrigger key={item} value={item}>
                {VIEW_LABELS[item]}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {PROGRESS_VIEWS.map((item) => {
          const View = item === 'overview' ? ProgressOverview : VIEWS[item];
          return (
            <TabsContent key={item} value={item} className="mt-2">
              {model ? <View model={model} /> : loading()}
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
}
