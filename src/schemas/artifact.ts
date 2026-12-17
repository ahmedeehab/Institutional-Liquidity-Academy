/**
 * An artifact package (Phase 14): the JSON file another installation of the academy imports. Checked before anything
 * is stored; unknown fields are dropped, sizes are bounded, and the settings are normalized by the template later.
 */

import * as z from './zod';
import {
  ACCENTS,
  ARTIFACT_DOCUMENT_VERSION,
  ARTIFACT_PACKAGE_FORMAT,
  ARTIFACT_PACKAGE_VERSION,
  PAGE_SIZES,
  TONES,
  TYPE_SCALES,
} from '@/engines/artifacts/types';
import { ARTIFACT_TEMPLATE_IDS } from '@/engines/artifacts/catalog';

const Text = (max = 100_000) => z.string().max(max);
const List = <T extends z.ZodType>(item: T, max = 5_000) => z.array(item).max(max);

const InlineSchema = z.object({
  text: Text(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  code: z.boolean().optional(),
  href: z
    .string()
    .max(2_000)
    .regex(/^https?:\/\//)
    .optional(),
});
const Runs = List(InlineSchema, 2_000);
const Tone = z.enum(TONES);
const FigureTone = z.enum(['bull', 'bear', 'neutral', 'accent', 'muted']);
const Finite = z.number().finite();

const FigureSchema = z.object({
  instrument: Text(40),
  timeframe: Text(10),
  precision: z.number().int().min(0).max(10),
  bars: List(z.tuple([Finite, Finite, Finite, Finite]), 2_000),
  levels: List(
    z.object({
      price: Finite,
      from: Finite,
      to: Finite.nullable(),
      label: Text(200),
      tone: FigureTone,
      dashed: z.boolean(),
    }),
    200,
  ),
  zones: List(
    z.object({ top: Finite, bottom: Finite, from: Finite, to: Finite.nullable(), label: Text(200), tone: FigureTone }),
    200,
  ),
  markers: List(
    z.object({ at: Finite, price: Finite, position: z.enum(['above', 'below']), label: Text(200), tone: FigureTone }),
    200,
  ),
  segments: List(
    z.object({
      a: z.object({ at: Finite, price: Finite }),
      b: z.object({ at: Finite, price: Finite }),
      label: Text(200),
      tone: FigureTone,
    }),
    200,
  ),
  bands: List(z.object({ from: Finite, to: Finite, label: Text(200) }), 50),
});

const BlockSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('heading'),
    level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
    text: Text(2_000),
  }),
  z.object({ type: z.literal('paragraph'), content: Runs, style: z.enum(['lead', 'muted', 'small']).optional() }),
  z.object({ type: z.literal('list'), ordered: z.boolean(), items: List(Runs, 2_000) }),
  z.object({
    type: z.literal('checklist'),
    items: List(
      z.object({
        text: Text(5_000),
        checked: z.boolean(),
        detail: Text(5_000).optional(),
        gate: z.boolean().optional(),
      }),
      2_000,
    ),
  }),
  z.object({
    type: z.literal('table'),
    columns: List(
      z.object({
        label: Text(500),
        align: z.enum(['left', 'right', 'center']).optional(),
        weight: Finite.positive().optional(),
      }),
      40,
    ),
    rows: List(List(Text(20_000), 40), 10_000),
    caption: Text(2_000).optional(),
  }),
  z.object({ type: z.literal('callout'), tone: Tone, title: Text(500), content: List(Runs, 500) }),
  z.object({ type: z.literal('facts'), items: List(z.object({ label: Text(200), value: Text(5_000) }), 200) }),
  z.object({
    type: z.literal('stats'),
    items: List(
      z.object({ label: Text(200), value: Text(200), detail: Text(1_000).optional(), tone: Tone.optional() }),
      100,
    ),
  }),
  z.object({
    type: z.literal('bars'),
    title: Text(500),
    items: List(z.object({ label: Text(500), value: Finite, display: Text(100), tone: Tone.optional() }), 1_000),
  }),
  z.object({
    type: z.literal('line'),
    title: Text(500),
    unit: Text(20),
    points: List(z.object({ label: Text(100), value: Finite }), 10_000),
  }),
  z.object({ type: z.literal('figure'), title: Text(500), caption: Text(5_000), figure: FigureSchema }),
  z.object({
    type: z.literal('cards'),
    cards: List(z.object({ front: Text(5_000), back: Text(5_000), tag: Text(200) }), 5_000),
  }),
  z.object({
    type: z.literal('qa'),
    showAnswers: z.boolean(),
    items: List(
      z.object({
        question: Text(5_000),
        options: List(Text(2_000), 20),
        answer: Text(5_000),
        explanation: Text(10_000),
        tag: Text(200),
      }),
      2_000,
    ),
  }),
  z.object({ type: z.literal('lines'), count: z.number().int().min(0).max(100), label: Text(200).optional() }),
  z.object({ type: z.literal('rule') }),
  z.object({ type: z.literal('page-break') }),
]);

export const ArtifactDocumentSchema = z.object({
  version: z.literal(ARTIFACT_DOCUMENT_VERSION),
  templateId: z.enum(ARTIFACT_TEMPLATE_IDS),
  label: Text(200),
  title: Text(500),
  subtitle: Text(1_000),
  author: Text(200),
  createdAt: z.number().int().nonnegative(),
  timeZone: Text(64),
  summary: Text(5_000),
  facts: List(z.object({ label: Text(200), value: Text(2_000) }), 100),
  sections: List(
    z.object({
      id: Text(200),
      title: Text(1_000),
      level: z.union([z.literal(1), z.literal(2)]),
      blocks: List(BlockSchema, 5_000),
    }),
    5_000,
  ),
  datasets: List(
    z.object({
      id: Text(100),
      title: Text(200),
      fileName: Text(100),
      columns: List(Text(200), 100),
      rows: List(List(Text(20_000), 100), 50_000),
    }),
    50,
  ),
  contentVersion: Text(40),
});

export const ArtifactPackageSchema = z.object({
  format: z.literal(ARTIFACT_PACKAGE_FORMAT),
  version: z.literal(ARTIFACT_PACKAGE_VERSION),
  exportedAt: z.number().int().nonnegative(),
  app: Text(200),
  artifact: z.object({
    title: Text(500),
    templateId: z.enum(ARTIFACT_TEMPLATE_IDS),
    tags: List(Text(40), 20),
    settings: z.unknown(),
    render: z.object({
      pageSize: z.enum(PAGE_SIZES),
      typeScale: z.enum(TYPE_SCALES),
      accent: z.enum(ACCENTS),
      cover: z.boolean(),
      toc: z.boolean(),
      chapterBreaks: z.boolean(),
      compress: z.boolean(),
    }),
    document: ArtifactDocumentSchema,
  }),
});

export type ParsedArtifactPackage = z.output<typeof ArtifactPackageSchema>;
