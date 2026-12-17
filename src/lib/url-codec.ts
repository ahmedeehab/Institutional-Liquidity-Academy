/**
 * URL search-param codecs (Blueprint §6.1, shareable view state). Decoding validates with Zod and
 * never throws; encoding writes params in a stable order so equal state gives equal URLs.
 */

import type * as z from '@/schemas/zod';
import type { ChartContext } from '@/chart-engine/core/types';
import { ChartContextSchema } from '@/schemas/chart-context';
import type { UrlCodec } from './types';

function paramsToObject(params: URLSearchParams): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of params) {
    if (value !== '') result[key] = value;
  }
  return result;
}

function issuesToMessages(issues: readonly z.core.$ZodIssue[]): string[] {
  return issues.map((issue) => (issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message));
}

/** Builds a codec from a schema that parses raw string params and a function that writes them back. */
export function createUrlCodec<T>(
  schema: z.ZodType<T, Record<string, string>>,
  encode: (value: T) => [string, string | number | null | undefined][],
): UrlCodec<T> {
  return {
    encode(value) {
      const params = new URLSearchParams();
      for (const [key, raw] of encode(value)) {
        if (raw === null || raw === undefined || raw === '') continue;
        params.set(key, String(raw));
      }
      return params;
    },
    decode(params) {
      const parsed = schema.safeParse(paramsToObject(params));
      return parsed.success
        ? { ok: true, value: parsed.data }
        : { ok: false, errors: issuesToMessages(parsed.error.issues) };
    },
  };
}

/** ChartContext deep links: /chart?src=scenario&recipe=…&seed=…&tf=H4,M15&ov=liquidity&t=…&mode=replay */
export const chartContextCodec: UrlCodec<ChartContext> = createUrlCodec(
  ChartContextSchema as unknown as z.ZodType<ChartContext, Record<string, string>>,
  (context) => {
    const source: [string, string | number | null | undefined][] =
      context.source.type === 'scenario'
        ? [
            ['src', 'scenario'],
            ['recipe', context.source.scenario.recipeId],
            ['seed', context.source.scenario.seed],
            ['cond', context.source.scenario.condition],
            ['arch', context.source.scenario.archetype],
            ['gv', context.source.scenario.generatorVersion],
          ]
        : [
            ['src', 'dataset'],
            ['ds', context.source.datasetId],
            ['sym', context.source.instrument],
          ];
    return [
      ...source,
      ['tf', context.timeframes.join(',')],
      ['ov', context.overlays.join(',')],
      ['t', context.cursor === null ? null : Math.floor(context.cursor / 1000)],
      ['mode', context.mode],
    ];
  },
);
