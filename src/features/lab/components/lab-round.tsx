'use client';

/** One round of any lab: the right exercise for the task, in answer or review mode. */

import type { ContentNode } from '@/engines/content';
import type { Rulebook } from '@/engines/core';
import type { GradeFactorId, GradingRubric } from '@/engines/grading/types';
import { ClassifyRound } from './classify-round';
import { DrawRound } from './draw-round';
import { GradeRound } from './grade-round';
import { MapRound } from './map-round';
import { PlanRound } from './plan-round';
import type { RoundProps } from './round-parts';

export interface LabRoundProps extends RoundProps {
  rulebook: Rulebook;
  rubric: GradingRubric | null;
  rules: Partial<Record<GradeFactorId, ContentNode[]>>;
}

export function LabRound({ rulebook, rubric, rules, ...props }: LabRoundProps) {
  switch (props.prepared.task.lab) {
    case 'map':
      return <MapRound {...props} />;
    case 'classify':
      return <ClassifyRound {...props} rulebook={rulebook} />;
    case 'draw':
      return <DrawRound {...props} />;
    case 'plan':
      return <PlanRound {...props} />;
    case 'grade':
      return rubric ? <GradeRound {...props} rubric={rubric} rules={rules} /> : null;
  }
}
