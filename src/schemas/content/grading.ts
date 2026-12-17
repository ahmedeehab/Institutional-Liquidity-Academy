/** content/grading/rubric.yaml: the house A+ rubric (A+ Trade Models). */

import * as z from '../zod';
import { GRADE_FACTOR_GROUPS, GRADE_FACTOR_IDS, SETUP_GRADES } from '@/engines/grading/types';
import { FractionSchema, MarkdownSchema, NonNegativeIntSchema, PositiveIntSchema, SemverSchema } from '../primitives';

const GradeFactorSchema = z.strictObject({
  id: z.enum(GRADE_FACTOR_IDS),
  group: z.enum(GRADE_FACTOR_GROUPS),
  label: z.string().min(1).max(60),
  weight: PositiveIntSchema,
  gate: z.boolean(),
  /** How the factor is measured, in the house words (Markdown). */
  rule: MarkdownSchema.min(1),
});

const GradeBandSchema = z.strictObject({
  grade: z.enum(SETUP_GRADES),
  minScore: NonNegativeIntSchema,
  maxMissedGates: NonNegativeIntSchema,
  /** What the grade means for the trade (Markdown). */
  meaning: MarkdownSchema.min(1),
});

const GradingParamsSchema = z.strictObject({
  htfLookbackDays: PositiveIntSchema,
  htfMinMoveAtr: z.number().positive(),
  liquidityMinScore: z.number().min(0).max(100),
  significanceMin: z.number().min(0).max(100),
  shiftMinBodyAtr: z.number().positive(),
  locationMinRetracement: FractionSchema,
  ote: z.tuple([FractionSchema, FractionSchema]),
  minReward: z.number().positive(),
  bonusReward: z.number().positive(),
});

export const GradingRubricFileSchema = z
  .strictObject({
    version: SemverSchema,
    factors: z.array(GradeFactorSchema),
    grades: z.array(GradeBandSchema),
    params: GradingParamsSchema,
  })
  .superRefine((rubric, ctx) => {
    const ids = rubric.factors.map((factor) => factor.id);
    for (const id of GRADE_FACTOR_IDS)
      if (ids.filter((candidate) => candidate === id).length !== 1)
        ctx.addIssue({ code: 'custom', path: ['factors'], message: `factor "${id}" must appear exactly once` });
    const grades = rubric.grades.map((band) => band.grade);
    if (grades.join() !== SETUP_GRADES.join())
      ctx.addIssue({
        code: 'custom',
        path: ['grades'],
        message: `grades must be ${SETUP_GRADES.join(', ')}, in order`,
      });
    rubric.grades.forEach((band, index) => {
      const next = rubric.grades[index + 1];
      if (next && next.minScore > band.minScore)
        ctx.addIssue({ code: 'custom', path: ['grades', index], message: 'a lower grade cannot ask for more points' });
    });
    const last = rubric.grades.at(-1);
    if (last && (last.minScore !== 0 || last.maxMissedGates < rubric.factors.length))
      ctx.addIssue({ code: 'custom', path: ['grades'], message: 'the last grade must catch every setup' });
    if (rubric.params.ote[0] >= rubric.params.ote[1])
      ctx.addIssue({ code: 'custom', path: ['params', 'ote'], message: 'the OTE band runs from low to high' });
    if (rubric.params.bonusReward < rubric.params.minReward)
      ctx.addIssue({
        code: 'custom',
        path: ['params', 'bonusReward'],
        message: 'the bonus asks for more than the gate',
      });
  });

export type GradingRubricFile = z.output<typeof GradingRubricFileSchema>;
