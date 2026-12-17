'use client';

/**
 * The profile page: the active profile, its record (streak, active time, mastery and every achievement unlocked, from
 * the tracker's snapshot) and the other profiles on this device.
 */

import Link from 'next/link';
import { EmptyState } from '@/components/common/empty-state';
import { Skeleton } from '@/components/ui/misc';
import { EXPERIENCE_LEVEL_LABELS } from '@/config/labels';
import { href } from '@/config/route-utils';
import { formatInZone } from '@/lib/time';
import { useProfileStore } from '@/stores/profile-store';
import { useProgressSummary } from '../hooks/use-snapshot';
import { formatMinutes } from '../labels';
import { AchievementBadge, EmptyNote, Figure, Section } from './parts';

export function ProfileOverview() {
  const { status, zone, snapshot } = useProgressSummary();
  const record = useProfileStore((state) => state.profile);
  const profiles = useProfileStore((state) => state.profiles);

  if (status === 'no-profile')
    return (
      <EmptyState
        icon="profile"
        title="No profile on this device yet"
        description="A profile keeps your progress, journal and settings in this browser."
        action={{ label: 'Create a profile', href: href('onboarding') }}
      />
    );
  if (!record || snapshot === undefined) return <Skeleton className="h-96 w-full rounded-xl" aria-busy="true" />;
  const unlocked = snapshot?.unlocked ?? [];
  const streak = snapshot?.streak;
  const facts = snapshot?.facts;

  return (
    <div className="flex flex-col gap-6">
      <Section
        id="active-profile-heading"
        title={record.name}
        description={EXPERIENCE_LEVEL_LABELS[record.experienceLevel]}
      >
        <p className="text-sm text-muted-foreground">
          Created {formatInZone(record.createdAt, zone, 'd MMMM yyyy')}. Switch or add profiles from the profile menu;
          each keeps its own progress, journal and settings on this device.{' '}
          <Link href={href('settings')} className="text-primary underline-offset-2 hover:underline">
            Settings
          </Link>
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Figure
            label="Streak"
            value={`${streak?.current ?? 0} ${streak?.current === 1 ? 'day' : 'days'}`}
            caption={`Longest ${streak?.longest ?? 0}`}
          />
          <Figure
            label="Active study"
            value={formatMinutes(streak?.totalMinutes ?? 0)}
            caption={`${streak?.goalDays ?? 0} goal days`}
          />
          <Figure
            label="Concepts proficient"
            value={String(facts?.conceptsProficient ?? 0)}
            caption={`${facts?.conceptsPractising ?? 0} practised · ${facts?.conceptsMastered ?? 0} mastered`}
          />
          <Figure
            label="Achievements"
            value={`${unlocked.length} / ${snapshot?.achievementCount ?? '–'}`}
            caption={unlocked[0] ? `Latest: ${unlocked[0].definition.title}` : 'None yet'}
          />
        </div>
      </Section>

      <Section
        id="profile-achievements-heading"
        title="Achievements unlocked"
        action={{ label: 'All achievements', href: href('progress', undefined, { view: 'achievements' }) }}
      >
        {unlocked.length === 0 ? (
          <EmptyNote>Nothing unlocked yet: open a concept, answer a question or play a lab round.</EmptyNote>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {unlocked.map((item) => (
              <AchievementBadge key={item.definition.id} status={item} zone={zone} />
            ))}
          </div>
        )}
      </Section>

      <Section id="profiles-heading" title="Profiles on this device">
        <ul className="flex flex-col divide-y">
          {profiles.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="font-medium">
                {item.name}
                {item.id === record.id && <span className="ml-2 text-xs text-success">Active</span>}
              </span>
              <span className="text-xs text-muted-foreground">
                Last active {formatInZone(item.lastActiveAt, zone, 'd MMM yyyy')}
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
