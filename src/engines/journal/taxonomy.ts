/**
 * The journal's tags (Blueprint §15.1 taxonomy): setups, mistakes, emotions and confluences. Mistakes, emotions and
 * confluences ship with the engine; the setups are the library's entry and A+ models, passed in from the content
 * index; and every category takes the trader's own tags. An entry keeps setups and confluences in `tags`, mistakes in
 * `mistakes` and emotions in `psychology.emotions`. Tag ids are unique across categories, so an id alone says which
 * category it belongs to.
 */

import type { MistakeTag } from '../evaluation/types';

export const TAG_CATEGORIES = ['setup', 'confluence', 'mistake', 'emotion'] as const;
export type TagCategory = (typeof TAG_CATEGORIES)[number];

export const TAG_CATEGORY_LABELS: Record<TagCategory, string> = {
  setup: 'Setups',
  confluence: 'Confluences',
  mistake: 'Mistakes',
  emotion: 'Emotions',
};

export interface TagDefinition {
  id: string;
  category: TagCategory;
  label: string;
  /** Shipped with the app (or the library's models) rather than made by the trader. */
  system: boolean;
}

/** A trader's own tag, kept per profile. */
export interface CustomTag {
  id: string;
  category: TagCategory;
  label: string;
}

export const MAX_CUSTOM_TAGS = 200;
export const MAX_TAG_LABEL = 40;

/** The simulator's mistakes (same ids, so captured trades keep theirs) and the ones only a trader can see. */
const SIMULATOR_MISTAKES: Record<MistakeTag, string> = {
  'against-setup': 'Against the setup',
  'entered-before-confirmation': 'Entered before confirmation',
  'against-htf-bias': 'Against the HTF bias',
  'outside-session-window': 'Outside my session windows',
  'stop-inside-sweep': 'Stop inside the sweep',
  'target-before-liquidity': 'Target short of the liquidity',
  'target-past-liquidity': 'Target past the liquidity',
  oversized: 'Oversized',
  'moved-stop-away': 'Moved the stop away',
  'early-break-even': 'Break-even too early',
  'no-invalidation-defined': 'No invalidation defined',
  'chased-displacement': 'Chased the displacement',
  'ignored-news-window': 'Traded into news',
  'revenge-trade': 'Revenge trade',
  'early-exit': 'Cut the winner short',
};

const SYSTEM_MISTAKES: Record<string, string> = {
  ...SIMULATOR_MISTAKES,
  fomo: 'Fear of missing out',
  'no-plan': 'No written plan',
  'skipped-checklist': 'Skipped the checklist',
  overtrading: 'Overtrading',
  'moved-target': 'Moved the target',
  'held-past-invalidation': 'Held past invalidation',
};

const SYSTEM_EMOTIONS: Record<string, string> = {
  calm: 'Calm',
  focused: 'Focused',
  confident: 'Confident',
  patient: 'Patient',
  hesitant: 'Hesitant',
  anxious: 'Anxious',
  fearful: 'Fearful',
  impatient: 'Impatient',
  greedy: 'Greedy',
  overconfident: 'Overconfident',
  frustrated: 'Frustrated',
  bored: 'Bored',
  tired: 'Tired',
  distracted: 'Distracted',
  euphoric: 'Euphoric',
};

const SYSTEM_CONFLUENCES: Record<string, string> = {
  'htf-bias-aligned': 'HTF bias aligned',
  'clear-draw': 'Clear draw on liquidity',
  'in-killzone': 'In a killzone',
  'liquidity-taken': 'Liquidity taken first',
  'inducement-cleared': 'Inducement cleared',
  'structure-shift': 'Market structure shift',
  displacement: 'Displacement',
  'smt-divergence': 'SMT divergence',
  'at-pd-array': 'Entry at a PD array',
  'premium-discount': 'Right side of premium and discount',
  'ote-zone': 'Inside the OTE zone',
  'opening-price': 'Respected the opening price',
  'no-news': 'No high-impact news near',
};

/** Emotions that call for a pause before the next trade (the editor flags them). */
export const CAUTION_EMOTIONS: readonly string[] = [
  'anxious',
  'fearful',
  'impatient',
  'greedy',
  'overconfident',
  'frustrated',
  'tired',
  'distracted',
  'euphoric',
];

const definitions = (category: TagCategory, labels: Record<string, string>): TagDefinition[] =>
  Object.entries(labels).map(([id, label]) => ({ id, category, label, system: true }));

export const SYSTEM_TAGS: Record<Exclude<TagCategory, 'setup'>, TagDefinition[]> = {
  confluence: definitions('confluence', SYSTEM_CONFLUENCES),
  mistake: definitions('mistake', SYSTEM_MISTAKES),
  emotion: definitions('emotion', SYSTEM_EMOTIONS),
};

/** Every tag a trader can pick, by category, with an index by id. */
export interface Taxonomy {
  byCategory: Record<TagCategory, TagDefinition[]>;
  byId: ReadonlyMap<string, TagDefinition>;
}

/**
 * The tags on offer: the library's models as setups, the shipped confluences, mistakes and emotions, and the
 * trader's own tags (a custom tag whose id is already taken is left out, so ids stay unique).
 */
export function buildTaxonomy(
  setups: readonly { id: string; title: string }[],
  custom: readonly CustomTag[],
): Taxonomy {
  const byCategory: Record<TagCategory, TagDefinition[]> = {
    setup: setups.map((setup) => ({ id: setup.id, category: 'setup', label: setup.title, system: true })),
    confluence: [...SYSTEM_TAGS.confluence],
    mistake: [...SYSTEM_TAGS.mistake],
    emotion: [...SYSTEM_TAGS.emotion],
  };
  const byId = new Map<string, TagDefinition>();
  for (const category of TAG_CATEGORIES) for (const tag of byCategory[category]) byId.set(tag.id, tag);
  for (const tag of custom) {
    if (byId.has(tag.id)) continue;
    const definition: TagDefinition = { ...tag, system: false };
    byCategory[tag.category].push(definition);
    byId.set(tag.id, definition);
  }
  for (const category of TAG_CATEGORIES)
    byCategory[category].sort((a, b) => Number(b.system) - Number(a.system) || a.label.localeCompare(b.label));
  return { byCategory, byId };
}

/** A tag's label; an id the taxonomy does not know (a deleted custom tag, an imported one) reads as itself. */
export function tagLabel(taxonomy: Taxonomy, id: string): string {
  return taxonomy.byId.get(id)?.label ?? id;
}

/** "Stop inside the sweep" → "stop-inside-the-sweep". */
export function slugTag(label: string): string {
  return label
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_TAG_LABEL);
}

export type CustomTagResult = { ok: true; tag: CustomTag } | { ok: false; reason: string };

/** A new custom tag from a label, with an id no other tag uses; refuses empty, long or duplicate labels. */
export function makeCustomTag(taxonomy: Taxonomy, category: TagCategory, label: string): CustomTagResult {
  const clean = label.replace(/\s+/g, ' ').trim();
  if (!clean) return { ok: false, reason: 'Enter a name for the tag.' };
  if (clean.length > MAX_TAG_LABEL) return { ok: false, reason: `Use at most ${MAX_TAG_LABEL} characters.` };
  const lower = clean.toLowerCase();
  const same = taxonomy.byCategory[category].find((tag) => tag.label.toLowerCase() === lower);
  if (same) return { ok: false, reason: `“${same.label}” is already a tag.` };
  const custom = taxonomy.byCategory[category].filter((tag) => !tag.system).length;
  if (custom >= MAX_CUSTOM_TAGS)
    return { ok: false, reason: `You can keep up to ${MAX_CUSTOM_TAGS} tags of your own.` };
  const base = slugTag(clean) || 'tag';
  let id = base;
  for (let suffix = 2; taxonomy.byId.has(id); suffix++) id = `${base}-${suffix}`;
  return { ok: true, tag: { id, category, label: clean } };
}

/** An entry's `tags` by category: setups, confluences, and ids the taxonomy no longer knows. */
export function splitTags(
  taxonomy: Taxonomy,
  tags: readonly string[],
): { setups: string[]; confluences: string[]; other: string[] } {
  const setups: string[] = [];
  const confluences: string[] = [];
  const other: string[] = [];
  for (const id of tags) {
    const category = taxonomy.byId.get(id)?.category;
    if (category === 'setup') setups.push(id);
    else if (category === 'confluence') confluences.push(id);
    else other.push(id);
  }
  return { setups, confluences, other };
}
