'use client';

/** Every achievement by category, unlocked ones with the day they unlocked, locked ones with how far along they are. */

import { useMemo } from 'react';
import { ACHIEVEMENT_CATEGORIES } from '@/engines/progress/types';
import type { ProgressModel } from '../types';
import { CATEGORY_LABELS } from '../labels';
import { AchievementBadge, Section } from './parts';

export function AchievementsView({ model }: { model: ProgressModel }) {
  const groups = useMemo(
    () =>
      ACHIEVEMENT_CATEGORIES.map((category) => ({
        category,
        items: model.achievements.filter((status) => status.definition.category === category),
      })).filter((group) => group.items.length > 0),
    [model.achievements],
  );
  const unlocked = model.achievements.filter((status) => status.unlocked).length;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground" data-testid="achievement-count">
        {unlocked} of {model.achievements.length} unlocked. Achievements unlock as you learn, practise, trade and
        journal; once unlocked they stay.
      </p>
      {groups.map((group) => (
        <Section
          key={group.category}
          id={`achievements-${group.category}`}
          title={CATEGORY_LABELS[group.category]}
          description={`${group.items.filter((status) => status.unlocked).length} of ${group.items.length}`}
        >
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {group.items.map((status) => (
              <AchievementBadge key={status.definition.id} status={status} zone={model.zone} />
            ))}
          </div>
        </Section>
      ))}
    </div>
  );
}
