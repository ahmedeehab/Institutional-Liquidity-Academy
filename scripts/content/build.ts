/**
 * Content compiler (Blueprint §8.7). Run with `npm run content`; the dev, build, typecheck, lint
 * and test scripts run it first.
 *
 * 1. Parse YAML and Markdown, expand the documented authoring shorthands (content/README.md).
 * 2. Validate every file against its Zod schema; resolve every id reference.
 * 3. Check coverage: 14 conditions, 9 archetypes, 8 timeframe profiles, 6 relationships and the
 *    question and card minimums for every published concept.
 * 4. Compile Markdown to render trees.
 * 5. Generate each example slot with the scenario engine and keep seeds that pass QA (cached).
 * 6. Write src/generated/manifest.json and src/generated/content/*.json.
 * Errors fail the build; drafts only warn.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { parse as parseYaml } from 'yaml';
import {
  COMPARISON_DIMENSIONS,
  COMPARISON_PAIR_IDS,
  DOMAIN_IDS,
  EXAMPLE_ARCHETYPES,
  FRAMEWORK_CONCEPT_GROUPS,
  FRAMEWORK_CONCEPT_IDS,
  libraryOfFamily,
  lookalikePairId,
  PRICE_ACTION_CONCEPT_GROUPS,
  PRICE_ACTION_CONCEPT_IDS,
  INDUCEMENT_CONCEPT_GROUPS,
  INDUCEMENT_CONCEPT_IDS,
  ENTRY_MODEL_CONCEPT_GROUPS,
  ENTRY_MODEL_CONCEPT_IDS,
  A_PLUS_MODEL_CONCEPT_GROUPS,
  A_PLUS_MODEL_CONCEPT_IDS,
  SESSIONS_CONCEPT_GROUPS,
  SESSIONS_CONCEPT_IDS,
  MARKET_CONDITIONS,
  MTF_RELATIONSHIPS,
  TIMEFRAME_IDS,
  type LiquidityClass,
  type MarketCondition,
  type ReliabilityTier,
  type Rulebook,
  type TimeframeId,
} from '../../src/engines/core';
import { MTF_ROLES, type MtfRole } from '../../src/engines/content';
import type {
  ArchetypeDefinition,
  ComparisonMatrixFile,
  Concept,
  ContentNode,
  Domain,
  FlashcardItem,
  GlossaryTerm,
  MarketConditionDefinition,
  QuestionItem,
} from '../../src/engines/content';
import type { EvidenceBinding } from '../../src/engines/evidence';
import {
  GRADE_FACTOR_IDS,
  GRADER_VERSION,
  gradeScenario,
  type GradeFactorId,
  type GradingRubric,
  type SetupGrade,
  type SetupGradeReport,
} from '../../src/engines/grading';
import type { LabId } from '../../src/engines/lab/types';
import { DEFAULT_SESSION_PROFILE, windowLabels } from '../../src/engines/scenario/session-clock';
import { generateScenario, GENERATOR_VERSION } from '../../src/engines/scenario/generate';
import { exampleRequest, scenarioInputsFrom } from '../../src/engines/scenario/examples';
import { hashString } from '../../src/engines/scenario/prng';
import { higherTimeframe, mainTake } from '../../src/engines/scenario/transform';
import type { ScenarioRecipe } from '../../src/engines/scenario';
import type {
  CompiledConceptBundle,
  CompiledMarkdown,
  CompiledModelGrading,
  ConceptCard,
  EntryModelProfile,
  LibraryIndex,
  LookalikePair,
} from '../../src/content-runtime/library-types';
import { SEED_MANIFEST } from '../../src/content-runtime/seed-manifest';
import { ROUTE_META } from '../../src/config/route-meta';
import { ROUTES } from '../../src/config/routes';
import { writeGuideChunks } from './guides';
import { compileCurriculum, writePracticeChunks } from './practice';
import type { CompileDiagnostic, ContentManifest, CoverageReport, NavManifest } from '../../src/content-runtime/types';
import {
  ArchetypeDefinitionSchema,
  ComparisonMatrixFileSchema,
  GlossaryFileSchema,
  MarketConditionDefinitionSchema,
} from '../../src/schemas/content/reference';
import {
  ConceptBodySchema,
  ConceptConditionsFileSchema,
  ConceptExamplesFileSchema,
  ConceptFileSchema,
} from '../../src/schemas/content/concept';
import { DomainSchema } from '../../src/schemas/content/curriculum';
import { LibraryDefaultsSchema, type LibraryDefaults } from '../../src/schemas/content/defaults';
import { FlashcardsFileSchema } from '../../src/schemas/content/flashcards';
import { QuestionsFileSchema } from '../../src/schemas/content/questions';
import { RulebookSchema } from '../../src/schemas/content/rulebook';
import {
  GradingRubricFileSchema,
  LabsFileSchema,
  type GradingRubricFile,
  type LabsFile,
} from '../../src/schemas/content';
import { ScenarioRecipeSchema } from '../../src/schemas/content/scenario';
import { conceptLabs, labCacheKey, labCatalog, slotLabs, writeLabChunks } from './lab';
import { compilePlaybookTemplates } from './playbooks';
import { compileMarkdown, splitSections } from './markdown';
import { expandRecipe as expandRecipeShorthand, PENETRATION } from './recipes';

const ROOT = join(import.meta.dirname, '..', '..');
const CONTENT = join(ROOT, 'content');
const OUT = join(ROOT, 'src', 'generated');
const OUT_CONTENT = join(OUT, 'content');
const QA_CACHE = join(OUT_CONTENT, 'qa-cache.json');
const CONTENT_VERSION = '1.0.0';
const REVIEW_DATE = '2026-12-15';
const MIN_QUESTIONS = 4;
const MIN_CARDS = 4;

const diagnostics: CompileDiagnostic[] = [];
const started = Date.now();

// ---- Up-to-date check: the npm pre-scripts run this before dev, build, typecheck, lint and test ------------

const FINGERPRINT = join(OUT_CONTENT, 'fingerprint.txt');
function fingerprint(): string {
  const hash = createHash('sha256');
  const walk = (dir: string) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else {
        const stat = statSync(path);
        hash.update(`${relative(ROOT, path)}:${stat.size}:${stat.mtimeMs}\n`);
      }
    }
  };
  // Every folder the compiler imports from (v1.0: all the engines, since the guide chunks use the artifact engine and
  // the study guide the execution engine; and the config, lib and schema modules they reach), so editing any of them
  // compiles again instead of leaving stale chunks.
  for (const dir of [
    'content',
    'scripts/content',
    'src/config',
    'src/content-runtime',
    'src/engines',
    'src/lib',
    'src/schemas',
  ])
    walk(join(ROOT, dir));
  return hash.digest('hex');
}
const inputs = fingerprint();
/** The lab chunks the last compile wrote are still in public/generated (it is easy to clear by hand). */
function labChunksPresent(): boolean {
  const indexFile = join(OUT_CONTENT, 'index.json');
  if (!existsSync(indexFile)) return false;
  const index = JSON.parse(readFileSync(indexFile, 'utf8')) as Partial<LibraryIndex>;
  const chunks = index.lab?.chunks;
  // The practice and guide chunks too (v1.0): any missing file means a full compile.
  const runtime = [
    ...Object.values(index.practice?.libraries ?? {}),
    ...(index.practice ? [index.practice.search] : []),
    ...Object.values(index.guides?.libraries ?? {}),
    ...(index.guides?.catalog ? [index.guides.catalog] : []),
  ];
  return (
    chunks !== undefined &&
    index.practice !== undefined &&
    index.practice !== null &&
    index.guides !== undefined &&
    index.guides !== null &&
    [chunks.inputs, ...Object.values(chunks.libraries), ...runtime].every((path) =>
      existsSync(join(ROOT, 'public', path)),
    )
  );
}
if (
  !process.argv.includes('--force') &&
  existsSync(FINGERPRINT) &&
  existsSync(join(OUT, 'manifest.json')) &&
  existsSync(join(OUT, 'nav-manifest.json')) &&
  labChunksPresent() &&
  readFileSync(FINGERPRINT, 'utf8') === inputs
) {
  console.log('content: up to date');
  process.exit(0);
}

/** Diagnostic codes group messages for the coverage report: the first word of the check that failed. */
function report(severity: 'error' | 'warning', file: string, path: string, message: string) {
  const code = /missing|unknown/.test(message)
    ? 'reference'
    : message.includes('YAML')
      ? 'syntax'
      : message.includes('expected')
        ? 'shape'
        : message.includes('QA')
          ? 'qa'
          : 'schema';
  diagnostics.push({ severity, file: relative(ROOT, file), path, code, message });
}

function readYaml(file: string): unknown {
  try {
    return parseYaml(readFileSync(file, 'utf8'));
  } catch (error) {
    report('error', file, '', `YAML: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

function yamlFiles(folder: string): string[] {
  const dir = join(CONTENT, folder);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.yaml'))
    .sort()
    .map((name) => join(dir, name));
}

type Schema<T> = {
  safeParse: (
    value: unknown,
  ) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
};

function validate<T>(schema: Schema<T>, value: unknown, file: string): T | null {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  for (const issue of result.error.issues.slice(0, 12))
    report('error', file, issue.path.map(String).join('.'), issue.message);
  return null;
}

const md: CompiledMarkdown = {};
function compile(key: string, markdown: string | null | undefined, file: string): ContentNode[] {
  if (!markdown) return [];
  const { nodes, issues } = compileMarkdown(markdown);
  for (const issue of issues) report('error', file, key, issue.message);
  return nodes;
}

// ---- Shorthand helpers -----------------------------------------------------------------------------------

type Raw = Record<string, unknown>;
const isRecord = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);
const asString = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);
/** A YAML flow sequence as unknown items (Array.isArray alone would type the items as any). */
const tuple = (value: unknown): unknown[] | null => (Array.isArray(value) ? (value as unknown[]) : null);
const items = (value: unknown): unknown[] => tuple(value) ?? [];

/** Probability and reliability are authored as a tier; the outcome definition follows the class. */
function evidence(tier: unknown, primary: LiquidityClass, kind: 'probability' | 'reliability'): EvidenceBinding {
  if (isRecord(tier)) return tier as unknown as EvidenceBinding;
  const authorTier = (['low', 'moderate', 'high'].includes(asString(tier)) ? tier : 'moderate') as ReliabilityTier;
  const continuation = primary === 'breakout' || primary === 'grab';
  return {
    authorTier,
    outcome: {
      success:
        kind === 'probability'
          ? continuation
            ? { type: 'continuation-atr', atr: 2 }
            : { type: 'reach-target-before-invalidation', target: 'opposing-pool', invalidation: 'beyond-extreme' }
          : { type: 'reach-r-multiple', r: 2 },
      horizonBars: 48,
      timeframe: 'reference',
    },
    strata: ['condition', 'session', 'timeframe', 'instrument'],
    minSample: 30,
  };
}

// ---- Load shared content ----------------------------------------------------------------------------------------

const defaultsFile = join(CONTENT, 'defaults', 'library.yaml');
const defaults: Partial<LibraryDefaults> =
  validate<LibraryDefaults>(LibraryDefaultsSchema, readYaml(defaultsFile), defaultsFile) ?? {};
const fill = (template: string, noun: string) => template.replaceAll('{noun}', noun);

const rulebookFiles = yamlFiles('rulebook');
const rulebookFile = rulebookFiles[rulebookFiles.length - 1];
const rulebook = rulebookFile ? validate<Rulebook>(RulebookSchema, readYaml(rulebookFile), rulebookFile) : null;
if (!rulebook) report('error', join(CONTENT, 'rulebook'), '', 'no valid rulebook');

// The house A+ rubric: the data goes to the grader, each factor's rule and each grade's meaning to Markdown.
const gradingFile = join(CONTENT, 'grading', 'rubric.yaml');
const gradingSource = existsSync(gradingFile)
  ? validate<GradingRubricFile>(GradingRubricFileSchema, readYaml(gradingFile), gradingFile)
  : null;
if (!gradingSource) report('error', gradingFile, '', 'the grading rubric is missing or invalid');
const gradingRubric: GradingRubric | null = gradingSource
  ? {
      version: gradingSource.version,
      factors: gradingSource.factors.map(({ id, group, label, weight, gate }) => ({ id, group, label, weight, gate })),
      grades: gradingSource.grades.map(({ grade, minScore, maxMissedGates }) => ({ grade, minScore, maxMissedGates })),
      params: gradingSource.params,
    }
  : null;
for (const factor of gradingSource?.factors ?? [])
  md[`grading.factor.${factor.id}`] = compile(`factors.${factor.id}.rule`, factor.rule, gradingFile);
for (const band of gradingSource?.grades ?? [])
  md[`grading.grade.${band.grade}`] = compile(`grades.${band.grade}.meaning`, band.meaning, gradingFile);
// The Learning Lab's five labs and three levels.
const labsFile = join(CONTENT, 'lab', 'labs.yaml');
const labsSource = existsSync(labsFile) ? validate<LabsFile>(LabsFileSchema, readYaml(labsFile), labsFile) : null;
if (!labsSource) report('error', labsFile, '', 'the lab definitions are missing or invalid');
const SESSION_WINDOW_IDS = new Set(DEFAULT_SESSION_PROFILE.windows.map((window) => window.id));

const domains: Domain[] = [];
for (const file of yamlFiles('domains')) {
  const domain = validate<Domain>(DomainSchema, readYaml(file), file);
  if (domain) {
    domains.push(domain);
    md[`domain.${domain.id}`] = compile(`domain.${domain.id}`, domain.description, file);
  }
}
domains.sort((a, b) => a.order - b.order);
for (const id of DOMAIN_IDS)
  if (!domains.some((domain) => domain.id === id))
    report('error', join(CONTENT, 'domains'), id, `missing domain "${id}"`);

const conditions: MarketConditionDefinition[] = [];
for (const file of yamlFiles('conditions')) {
  const definition = validate<MarketConditionDefinition>(MarketConditionDefinitionSchema, readYaml(file), file);
  if (!definition) continue;
  if (basename(file, '.yaml') !== definition.id) report('error', file, 'id', 'file name must match the id');
  conditions.push(definition);
  md[`condition.${definition.id}.description`] = compile('description', definition.description, file);
  md[`condition.${definition.id}.teachingNotes`] = compile('teachingNotes', definition.teachingNotes, file);
}
conditions.sort((a, b) => MARKET_CONDITIONS.indexOf(a.id) - MARKET_CONDITIONS.indexOf(b.id));
for (const id of MARKET_CONDITIONS)
  if (!conditions.some((condition) => condition.id === id))
    report('error', join(CONTENT, 'conditions'), id, `missing condition "${id}"`);

const archetypes: ArchetypeDefinition[] = [];
for (const file of yamlFiles('archetypes')) {
  const definition = validate<ArchetypeDefinition>(ArchetypeDefinitionSchema, readYaml(file), file);
  if (!definition) continue;
  archetypes.push(definition);
  md[`archetype.${definition.id}.description`] = compile('description', definition.description, file);
}
archetypes.sort((a, b) => EXAMPLE_ARCHETYPES.indexOf(a.id) - EXAMPLE_ARCHETYPES.indexOf(b.id));
for (const id of EXAMPLE_ARCHETYPES)
  if (!archetypes.some((archetype) => archetype.id === id))
    report('error', join(CONTENT, 'archetypes'), id, `missing archetype "${id}"`);

const comparisonFile = join(CONTENT, 'comparisons', 'base-matrix.yaml');
/** Canonical example concept for each class; its clean and failed slots illustrate the comparison cells. */
const CLASS_EXEMPLAR: Record<string, string> = {
  sweep: 'liquidity-sweeps',
  grab: 'liquidity-grabs',
  reclaim: 'liquidity-reclaims',
  breakout: 'liquidity-breakouts',
};
function expandComparisons(raw: unknown): unknown {
  if (!isRecord(raw) || !isRecord(raw.classes) || !isRecord(raw.pairs)) return raw;
  const classes = raw.classes as Record<string, Record<string, string>>;
  const pairs = raw.pairs as Record<string, Raw>;
  return {
    version: raw.version,
    matrices: Object.fromEntries(
      COMPARISON_PAIR_IDS.map((pair) => {
        const [a, b] = pair.split('-vs-') as [string, string];
        return [
          pair,
          {
            pair,
            a,
            b,
            summary: asString(pairs[pair]?.summary),
            cells: Object.fromEntries(
              COMPARISON_DIMENSIONS.map((dimension) => [
                dimension,
                {
                  dimension,
                  a: classes[a]?.[dimension] ?? '',
                  b: classes[b]?.[dimension] ?? '',
                  ruleRefs: [`classification.${a}`, `classification.${b}`],
                  exampleSlotIds: [`${CLASS_EXEMPLAR[a]}-clean`, `${CLASS_EXEMPLAR[b]}-clean`],
                },
              ]),
            ),
          },
        ];
      }),
    ),
  };
}
const comparisons = existsSync(comparisonFile)
  ? validate<ComparisonMatrixFile>(
      ComparisonMatrixFileSchema,
      expandComparisons(readYaml(comparisonFile)),
      comparisonFile,
    )
  : null;
if (!comparisons) report('error', comparisonFile, '', 'the comparison base matrix is missing or invalid');
for (const pair of COMPARISON_PAIR_IDS) {
  const matrix = comparisons?.matrices[pair];
  if (!matrix) continue;
  md[`compare.${pair}.summary`] = compile('summary', matrix.summary, comparisonFile);
  for (const [dimension, cell] of Object.entries(matrix.cells)) {
    md[`compare.${pair}.${dimension}.a`] = compile(dimension, cell.a, comparisonFile);
    md[`compare.${pair}.${dimension}.b`] = compile(dimension, cell.b, comparisonFile);
  }
}

const glossaryFile = join(CONTENT, 'glossary', 'terms.yaml');
const rawGlossary = existsSync(glossaryFile) ? readYaml(glossaryFile) : { terms: [] };
if (isRecord(rawGlossary) && Array.isArray(rawGlossary.terms)) {
  rawGlossary.terms = items(rawGlossary.terms).map((term) =>
    isRecord(term)
      ? { aliases: [], abbreviation: null, relatedConceptIds: [], relatedTermIds: [], disambiguation: null, ...term }
      : term,
  );
}
const glossary = validate<{ terms: GlossaryTerm[] }>(GlossaryFileSchema, rawGlossary, glossaryFile)?.terms ?? [];
glossary.sort((a, b) => a.term.localeCompare(b.term));
for (const term of glossary) {
  md[`term.${term.id}.definition`] = compile('definition', term.definition, glossaryFile);
  if (term.disambiguation) {
    md[`term.${term.id}.note`] = compile('note', term.disambiguation.note, glossaryFile);
    md[`term.${term.id}.house`] = compile('house', term.disambiguation.houseDefinition, glossaryFile);
  }
}

// ---- Recipes ----------------------------------------------------------------------------------------------------

const recipes = new Map<string, ScenarioRecipe>();
for (const file of yamlFiles('recipes')) {
  const raw = readYaml(file);
  if (!isRecord(raw)) continue;
  const id = basename(file, '.yaml');
  const recipe = validate<ScenarioRecipe>(
    ScenarioRecipeSchema,
    expandRecipeShorthand(raw, id, file, (at, path, message) => report('error', at, path, message)),
    file,
  );
  if (recipe) recipes.set(id, recipe);
}

// ---- Concepts ---------------------------------------------------------------------------------------------------

const bundles: CompiledConceptBundle[] = [];
const conceptRoot = join(CONTENT, 'concepts');
const conceptFolders = existsSync(conceptRoot)
  ? readdirSync(conceptRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
  : [];
const CONCEPT_GROUPS: Record<string, readonly string[]> = {
  ...FRAMEWORK_CONCEPT_GROUPS,
  ...PRICE_ACTION_CONCEPT_GROUPS,
  ...INDUCEMENT_CONCEPT_GROUPS,
  ...SESSIONS_CONCEPT_GROUPS,
  ...ENTRY_MODEL_CONCEPT_GROUPS,
  ...A_PLUS_MODEL_CONCEPT_GROUPS,
};
const familyOf = new Map<string, string>();
for (const [family, ids] of Object.entries(CONCEPT_GROUPS)) for (const id of ids) familyOf.set(id, family);

const MTF_ROLE_SET = new Set<string>(MTF_ROLES);

const examplesToCheck: { conceptId: string; slotIndex: number; recipe: ScenarioRecipe }[] = [];

for (const id of conceptFolders) {
  const folder = join(conceptRoot, id);
  const file = (name: string) => join(folder, name);
  const rawConcept = readYaml(file('concept.yaml'));
  if (!isRecord(rawConcept)) {
    report('error', file('concept.yaml'), '', 'missing or empty concept.yaml');
    continue;
  }
  const classification = isRecord(rawConcept.classification) ? rawConcept.classification : {};
  const primary = asString(classification.primary, 'sweep') as LiquidityClass;
  const volatility = isRecord(classification.volatility) ? classification.volatility : {};
  const noun = asString(rawConcept.noun, asString(rawConcept.title).toLowerCase());
  const mtfRaw = isRecord(rawConcept.mtf) ? rawConcept.mtf : {};
  const band = defaults.mtfBands?.[asString(mtfRaw.band, 'intraday')];
  if (!band) report('error', file('concept.yaml'), 'mtf.band', `unknown band "${asString(mtfRaw.band)}"`);
  const roleOverrides = isRecord(mtfRaw.roles) ? mtfRaw.roles : {};
  const noteOverrides = isRecord(mtfRaw.notes) ? mtfRaw.notes : {};
  const profiles = Object.fromEntries(
    TIMEFRAME_IDS.map((tf) => {
      const roleText = asString(roleOverrides[tf], band?.[tf] ?? 'not-applicable');
      if (!MTF_ROLE_SET.has(roleText))
        report('error', file('concept.yaml'), `mtf.roles.${tf}`, `unknown role "${roleText}"`);
      const role = (MTF_ROLE_SET.has(roleText) ? roleText : 'not-applicable') as MtfRole;
      return [
        tf,
        {
          role,
          typicalDurationBars: defaults.roleBars?.[role] ?? null,
          notes: asString(noteOverrides[tf], fill(defaults.roleNotes?.[role] ?? '', noun)),
        },
      ];
    }),
  );
  const relationshipsRaw = isRecord(rawConcept.relationships) ? rawConcept.relationships : {};
  const relationships = Object.fromEntries(
    MTF_RELATIONSHIPS.map((relationship) => [
      relationship,
      {
        explanation: asString(relationshipsRaw[relationship], fill(defaults.relationships?.[relationship] ?? '', noun)),
        exampleSlotId: `${id}-multi-timeframe`,
      },
    ]),
  );
  const conceptFile = validate(
    ConceptFileSchema as unknown as Schema<
      Omit<Concept, 'definition' | 'institutionalIntent' | 'mechanics' | 'conditions' | 'examples'>
    >,
    {
      id,
      slug: asString(rawConcept.slug, id),
      title: rawConcept.title,
      aliases: rawConcept.aliases ?? [],
      family: rawConcept.family ?? familyOf.get(id),
      domainIds: rawConcept.domains ?? [],
      summary: rawConcept.summary,
      rulebookRefs: rawConcept.rulebookRefs ?? [],
      classification: {
        primary,
        hybridSequence: classification.hybridSequence ?? null,
        intent: classification.intent,
        intentNote: classification.intentNote,
        probability: evidence(classification.probability, primary, 'probability'),
        reliability: evidence(classification.reliability, primary, 'reliability'),
        volatilityProfile: {
          preferredRegime: volatility.regime ?? 'any',
          penetrationAtr: volatility.penetration ?? PENETRATION[primary],
          resolutionBars: volatility.resolution ?? [1, 6],
          expansionAfterAtr: volatility.expansion ?? [1, 3],
        },
        failureCharacteristics: items(classification.failures).map((entry) => {
          const failure = tuple(entry);
          if (!failure) return entry;
          if (failure.length === 2 || (failure.length === 3 && /^[a-z][\w.]*$/i.test(String(failure[2])))) {
            return { signal: failure[0], explanation: failure[1], ruleRef: failure[2] ?? null };
          }
          report(
            'error',
            file('concept.yaml'),
            'classification.failures',
            `expected [signal, explanation, ruleRef?] in "${String(failure[0])}"; quote text that contains commas`,
          );
          return null;
        }),
      },
      mtf: { profiles, relationships },
      comparisons: rawConcept.comparisons ?? [],
      prerequisites: rawConcept.prerequisites ?? [],
      related: rawConcept.related ?? [],
      difficulty: rawConcept.difficulty,
      estimatedMinutes: rawConcept.minutes,
      editorial: {
        status: rawConcept.status ?? 'published',
        version: Number(rawConcept.version ?? 1),
        lastReviewed: REVIEW_DATE,
        reviewer: 'ILA editorial',
      },
    },
    file('concept.yaml'),
  );

  const bodyText = existsSync(file('body.md')) ? readFileSync(file('body.md'), 'utf8') : '';
  const sections = splitSections(bodyText);
  const body = validate(
    ConceptBodySchema as unknown as Schema<Pick<Concept, 'definition' | 'institutionalIntent' | 'mechanics'>>,
    {
      definition: sections.get('definition'),
      institutionalIntent: sections.get('institutional intent'),
      mechanics: {
        formation: sections.get('formation'),
        confirmation: sections.get('confirmation'),
        invalidation: sections.get('invalidation'),
        entry: sections.get('entry'),
        stop: sections.get('stop'),
        targets: sections.get('targets'),
        management: sections.get('management'),
      },
    },
    file('body.md'),
  );

  const conditionsRaw = readYaml(file('conditions.yaml'));
  const conditionEntries = isRecord(conditionsRaw) ? conditionsRaw : {};
  const examplesRaw = readYaml(file('examples.yaml'));
  const exampleEntries = isRecord(examplesRaw) ? examplesRaw : {};
  const slots = EXAMPLE_ARCHETYPES.filter((archetype) => exampleEntries[archetype] !== undefined).map((archetype) => {
    const entry = exampleEntries[archetype];
    if (!Array.isArray(entry) || entry.length !== 3)
      report(
        'error',
        file('examples.yaml'),
        archetype,
        'expected [condition, timeframe, objective]; quote text that contains commas',
      );
    const [condition, timeframe, objective] = (Array.isArray(entry) ? entry : []) as [
      MarketCondition,
      TimeframeId,
      string,
    ];
    const primaryTf = archetype === 'multi-timeframe' ? higherTimeframe(timeframe) : timeframe;
    const lower =
      timeframe === 'M1'
        ? timeframe
        : (['M1', 'M5', 'M15', 'H1', 'H4', 'D1'] as TimeframeId[])[
            Math.max(0, ['M1', 'M5', 'M15', 'H1', 'H4', 'D1'].indexOf(timeframe) - 1)
          ]!;
    return {
      id: `${id}-${archetype}`,
      archetype,
      condition,
      recipeId: id,
      seeds: [hashString(`${id}|${archetype}|${condition}`) % 100_000],
      primaryTimeframe: primaryTf,
      timeframes:
        archetype === 'multi-timeframe'
          ? [primaryTf, timeframe, lower]
          : [timeframe, higherTimeframe(timeframe), lower],
      objective,
      narrative: [],
      qaStatus: 'pending' as const,
    };
  });
  const examples = validate(
    ConceptExamplesFileSchema as unknown as Schema<{ examples: Concept['examples'] }>,
    { examples: slots },
    file('examples.yaml'),
  );
  const conditionBehaviors = validate(
    ConceptConditionsFileSchema as unknown as Schema<Concept['conditions']>,
    Object.fromEntries(
      Object.entries(conditionEntries).map(([condition, value]) => {
        const entry = tuple(value);
        if (!entry || entry.length < 2 || entry.length > 3) {
          report(
            'error',
            file('conditions.yaml'),
            condition,
            'expected [tier, behaviour, risk?]; quote text that contains commas',
          );
        }
        const [tier, behaviour, risk] = entry ?? [null, null, null];
        return [
          condition,
          {
            behaviour: asString(behaviour),
            parameterAdjustments: {},
            reliabilityTier: tier,
            riskNotes: asString(risk, defaults.conditionRisks?.[condition as MarketCondition] ?? ''),
            exampleSlotIds: slots.filter((slot) => slot.condition === condition).map((slot) => slot.id),
          },
        ];
      }),
    ),
    file('conditions.yaml'),
  );
  for (const condition of MARKET_CONDITIONS)
    if (!(condition in conditionEntries))
      report('error', file('conditions.yaml'), condition, `missing condition "${condition}"`);

  const questionsRaw = readYaml(file('questions.yaml'));
  const questionList = Array.isArray(questionsRaw) ? questionsRaw : [];
  const difficulty = Number(rawConcept.difficulty ?? 3);
  const questions =
    validate(
      QuestionsFileSchema as unknown as Schema<{ items: QuestionItem[] }>,
      {
        items: questionList.filter(isRecord).map((question, index) => {
          const type = asString(question.type, 'single-choice');
          const answers = new Set(
            Array.isArray(question.answer) ? question.answer.map(String) : [String(question.answer)],
          );
          const options = items(question.options).map((value) => {
            const option = tuple(value);
            if (!option) return value;
            if (option.length < 2 || option.length > 3) {
              report(
                'error',
                file('questions.yaml'),
                `${index}.options`,
                `expected [id, text, feedback?] in "${String(option[1])}"; quote text that contains commas`,
              );
            }
            // Feedback explains a wrong choice. On the right answer it almost always means unquoted text was split
            // at a comma ("[a, Beyond the extreme, plus spread]").
            if (option.length === 3 && answers.has(String(option[0])))
              report(
                'error',
                file('questions.yaml'),
                `${index}.options`,
                `the answer "${String(option[1])}" has feedback "${String(option[2])}"; quote option text that contains commas`,
              );
            return {
              id: String(option[0]),
              text: String(option[1]),
              feedback: typeof option[2] === 'string' ? option[2] : null,
            };
          });
          const answer =
            type === 'true-false'
              ? { type, value: question.answer === true, justificationOptionId: null }
              : type === 'multi-select'
                ? { type, optionIds: question.answer }
                : { type, optionId: String(question.answer) };
          return {
            id: `${id}-q${index + 1}`,
            type,
            status: 'published',
            version: 1,
            stem: question.stem,
            media: null,
            options,
            answer,
            tolerance: null,
            explanation: question.explanation,
            revealOverlays: [],
            hints: question.hint ? [{ text: question.hint, penalty: 0.25 }] : [],
            tags: {
              conceptIds: [id],
              archetype: null,
              condition: question.condition ?? null,
              timeframe: null,
              classification: question.classification ?? null,
              difficulty: Number(question.difficulty ?? difficulty),
              cognitiveLevel: question.level ?? 'understand',
            },
            points: 1,
            timeLimitSec: null,
          };
        }),
        templates: [],
      },
      file('questions.yaml'),
    )?.items ?? [];

  const cardsRaw = readYaml(file('flashcards.yaml'));
  const cards =
    validate(
      FlashcardsFileSchema as unknown as Schema<{ cards: FlashcardItem[] }>,
      {
        cards: items(cardsRaw).map((value, index) => {
          const card = tuple(value);
          if (!card || card.length < 2 || card.length > 3)
            report(
              'error',
              file('flashcards.yaml'),
              String(index),
              'expected [front, back, type?]; quote text that contains commas',
            );
          const [front, back, type] = card ?? [null, null, null];
          return {
            id: `${id}-c${index + 1}`,
            type: type ?? 'basic',
            deckIds: [`concept:${id}`, `family:${asString(rawConcept.family ?? familyOf.get(id))}`],
            front: { markdown: front, scenario: null },
            back: { markdown: back, scenario: null },
            conceptIds: [id],
            archetype: null,
            condition: null,
            timeframe: null,
            difficulty,
            tags: [asString(rawConcept.family ?? familyOf.get(id))],
            siblingGroup: null,
            status: 'published',
          };
        }),
      },
      file('flashcards.yaml'),
    )?.cards ?? [];

  const recipe = recipes.get(id);
  if (!recipe) report('error', file('concept.yaml'), 'recipe', `no recipe at content/recipes/${id}.yaml`);
  // One chart question per concept, answered by the generator's ground truth: classify the main take.
  const mainTakeSpec = recipe ? mainTake(recipe.events) : null;
  const cleanSlot = slots.find((slot) => slot.archetype === 'clean');
  if (mainTakeSpec && cleanSlot) {
    const hybridSequence = mainTakeSpec.hybridSequence ?? null;
    questions.push({
      id: `${id}-q-chart`,
      type: 'classify-event',
      status: 'published',
      version: 1,
      stem: 'Classify the highlighted liquidity event on this chart.',
      media: {
        type: 'scenario',
        scenario: {
          recipeId: id,
          seed: cleanSlot.seeds[0] ?? 1,
          condition: cleanSlot.condition,
          archetype: 'clean',
          generatorVersion: GENERATOR_VERSION,
        },
        timeframes: [cleanSlot.primaryTimeframe],
        cursor: { type: 'after-event', eventSpecId: mainTakeSpec.id, bars: 6 },
        overlays: ['liquidity', 'sessions'],
      },
      options: [],
      answer: { type: 'classify-event', class: mainTakeSpec.resolution, hybridSequence },
      tolerance: null,
      explanation: `The engineered event is a **${mainTakeSpec.resolution}${hybridSequence ? ` (${hybridSequence.join(' → ')})` : ''}**. Check the closes beyond the level and the reaction in the bars after it.`,
      revealOverlays: ['events', 'structure', 'pd-arrays'],
      hints: [{ text: 'Count the candles that **closed** beyond the level on the chart timeframe.', penalty: 0.25 }],
      tags: {
        conceptIds: [id],
        archetype: 'clean',
        condition: cleanSlot.condition,
        timeframe: cleanSlot.primaryTimeframe,
        classification: mainTakeSpec.resolution,
        difficulty: Math.min(5, difficulty) as never,
        cognitiveLevel: 'apply',
      },
      points: 2,
      timeLimitSec: null,
    });
  }
  if (!conceptFile || !body || !examples || !conditionBehaviors || !recipe) continue;

  const concept: Concept = { ...conceptFile, ...body, conditions: conditionBehaviors, examples: examples.examples };
  const conceptMd: CompiledMarkdown = {};
  const put = (key: string, markdown: string) => {
    conceptMd[key] = compile(key, markdown, file('concept'));
  };
  put('definition', concept.definition);
  put('institutionalIntent', concept.institutionalIntent);
  for (const key of Object.keys(concept.mechanics) as (keyof Concept['mechanics'])[])
    put(`mechanics.${key}`, concept.mechanics[key]);
  put('intentNote', concept.classification.intentNote);
  // Candle and structure behaviour, for side-by-side comparisons with lookalike concepts.
  if (typeof rawConcept.candle === 'string') put('profile.candle', rawConcept.candle);
  if (typeof rawConcept.structure === 'string') put('profile.structure', rawConcept.structure);
  concept.classification.failureCharacteristics.forEach((failure, index) =>
    put(`failure.${index}`, failure.explanation),
  );
  for (const [condition, behavior] of Object.entries(concept.conditions)) {
    put(`conditions.${condition}.behaviour`, behavior.behaviour);
    if (behavior.riskNotes) put(`conditions.${condition}.risk`, behavior.riskNotes);
  }
  for (const [tf, profile] of Object.entries(concept.mtf.profiles)) put(`mtf.${tf}`, profile.notes);
  for (const [relationship, note] of Object.entries(concept.mtf.relationships))
    put(`relationships.${relationship}`, note.explanation);
  const keyPoints = sections.get('key points');
  if (keyPoints) put('keyPoints', keyPoints);
  const misconceptions = sections.get('misconceptions');
  if (misconceptions) put('misconceptions', misconceptions);
  for (const question of questions) {
    put(`question.${question.id}.stem`, question.stem);
    put(`question.${question.id}.explanation`, question.explanation);
  }
  for (const card of cards) {
    put(`card.${card.id}.front`, card.front.markdown);
    put(`card.${card.id}.back`, card.back.markdown);
  }
  if (questions.length < MIN_QUESTIONS)
    report(
      concept.editorial.status === 'published' ? 'error' : 'warning',
      file('questions.yaml'),
      '',
      `${questions.length} questions; at least ${MIN_QUESTIONS} required`,
    );
  if (cards.length < MIN_CARDS)
    report(
      concept.editorial.status === 'published' ? 'error' : 'warning',
      file('flashcards.yaml'),
      '',
      `${cards.length} cards; at least ${MIN_CARDS} required`,
    );
  // Entry models carry an execution profile: window, timeframes, entry type, checklist, stop, target and R range.
  let model: EntryModelProfile | undefined;
  const rawModel = rawConcept.model;
  const isEntryModel = libraryOfFamily(concept.family) === 'entry-models';
  const isAPlusModel = libraryOfFamily(concept.family) === 'a-plus-models';
  if (isRecord(rawModel)) {
    const frames = isRecord(rawModel.timeframes) ? rawModel.timeframes : {};
    const checklist = Array.isArray(rawModel.checklist) ? rawModel.checklist : [];
    const rr = Array.isArray(rawModel.rr) ? rawModel.rr : [];
    const entryType = rawModel.entry;
    const problems: string[] = [];
    for (const role of ['bias', 'setup', 'entry'])
      if (!(TIMEFRAME_IDS as readonly unknown[]).includes(frames[role])) problems.push(`timeframes.${role}`);
    if (entryType !== 'limit' && entryType !== 'confirmation' && entryType !== 'market') problems.push('entry');
    if (checklist.length < 3 || checklist.some((step) => typeof step !== 'string')) problems.push('checklist (3+)');
    if (rr.length !== 2 || rr.some((value) => typeof value !== 'number')) problems.push('rr');
    for (const key of ['window', 'stop', 'target']) if (typeof rawModel[key] !== 'string') problems.push(key);
    if (problems.length > 0) report('error', file('concept.yaml'), 'model', `invalid: ${problems.join(', ')}`);
    else {
      put('model.window', rawModel.window as string);
      put('model.stop', rawModel.stop as string);
      put('model.target', rawModel.target as string);
      checklist.forEach((step, index) => put(`model.checklist.${index}`, step as string));
      model = {
        timeframes: { bias: frames.bias as string, setup: frames.setup as string, entry: frames.entry as string },
        entryType: entryType as EntryModelProfile['entryType'],
        checklist: checklist.length,
        rr: [rr[0] as number, rr[1] as number],
      };
    }
  } else if (isEntryModel || isAPlusModel)
    report('error', file('concept.yaml'), 'model', `${isAPlusModel ? 'an A+' : 'an entry'} model needs a model block`);
  // A+ models name the entry model they upgrade, the factors they add as gates and the session windows they trade.
  let grading: CompiledModelGrading | undefined;
  const rawGrading = rawConcept.grading;
  if (isRecord(rawGrading)) {
    const upgrades = asString(rawGrading.upgrades);
    const requires = items(rawGrading.requires);
    const windows = items(rawGrading.windows);
    const problems: string[] = [];
    if (!(ENTRY_MODEL_CONCEPT_IDS as readonly string[]).includes(upgrades)) problems.push('upgrades (an entry model)');
    for (const factor of requires)
      if (!(GRADE_FACTOR_IDS as readonly unknown[]).includes(factor))
        problems.push(`requires: unknown factor "${String(factor)}"`);
    for (const window of windows)
      if (typeof window !== 'string' || !SESSION_WINDOW_IDS.has(window))
        problems.push(`windows: unknown session window "${String(window)}"`);
    if (!isAPlusModel) problems.push('only A+ models are graded');
    if (problems.length > 0) report('error', file('concept.yaml'), 'grading', `invalid: ${problems.join(', ')}`);
    else
      grading = {
        upgrades,
        requires: requires as GradeFactorId[],
        windows: windows as string[],
        curated: {},
      };
  } else if (isAPlusModel) report('error', file('concept.yaml'), 'grading', 'an A+ model needs a grading block');
  bundles.push({
    concept,
    md: conceptMd,
    recipe,
    questions,
    cards,
    ...(model ? { model } : {}),
    ...(grading ? { grading } : {}),
  });
  concept.examples.forEach((_, slotIndex) => examplesToCheck.push({ conceptId: id, slotIndex, recipe }));
}

for (const id of FRAMEWORK_CONCEPT_IDS) {
  if (!bundles.some((bundle) => bundle.concept.id === id))
    report('error', conceptRoot, id, `framework concept "${id}" is missing`);
}
for (const id of PRICE_ACTION_CONCEPT_IDS) {
  if (!bundles.some((bundle) => bundle.concept.id === id))
    report('error', conceptRoot, id, `price action concept "${id}" is missing`);
}
for (const id of INDUCEMENT_CONCEPT_IDS) {
  if (!bundles.some((bundle) => bundle.concept.id === id))
    report('error', conceptRoot, id, `inducement concept "${id}" is missing`);
}
for (const id of SESSIONS_CONCEPT_IDS) {
  if (!bundles.some((bundle) => bundle.concept.id === id))
    report('error', conceptRoot, id, `sessions, SMT and timeframe concept "${id}" is missing`);
}
for (const id of ENTRY_MODEL_CONCEPT_IDS) {
  if (!bundles.some((bundle) => bundle.concept.id === id))
    report('error', conceptRoot, id, `entry model "${id}" is missing`);
}
for (const id of A_PLUS_MODEL_CONCEPT_IDS) {
  if (!bundles.some((bundle) => bundle.concept.id === id))
    report('error', conceptRoot, id, `A+ model "${id}" is missing`);
}

// ---- Lookalike comparisons ---------------------------------------------------------------------------------------

const lookalikeFile = join(CONTENT, 'comparisons', 'lookalikes.yaml');
const lookalikes: LookalikePair[] = [];
{
  const raw = existsSync(lookalikeFile) ? readYaml(lookalikeFile) : null;
  const known = new Set(bundles.map((bundle) => bundle.concept.id));
  items(isRecord(raw) ? raw.pairs : []).forEach((entry, index) => {
    const pair = tuple(entry);
    const [a, b, verdict] = pair ?? [];
    if (typeof a !== 'string' || typeof b !== 'string' || typeof verdict !== 'string') {
      report('error', lookalikeFile, `pairs.${index}`, 'expected [conceptA, conceptB, verdict]');
      return;
    }
    for (const id of [a, b])
      if (!known.has(id)) report('error', lookalikeFile, `pairs.${index}`, `unknown concept "${id}"`);
    const id = lookalikePairId(a, b);
    lookalikes.push({ id, a, b });
    md[`lookalike.${id}.verdict`] = compile('verdict', verdict, lookalikeFile);
  });
  // Every price action, inducement, entry model and A+ concept is compared with at least one lookalike.
  for (const id of [
    ...PRICE_ACTION_CONCEPT_IDS,
    ...INDUCEMENT_CONCEPT_IDS,
    ...ENTRY_MODEL_CONCEPT_IDS,
    ...A_PLUS_MODEL_CONCEPT_IDS,
  ]) {
    if (known.has(id) && !lookalikes.some((pair) => pair.a === id || pair.b === id))
      report('error', lookalikeFile, id, `concept "${id}" has no lookalike comparison`);
  }
  // An A+ model is compared with the entry model it upgrades.
  for (const bundle of bundles) {
    const upgrades = bundle.grading?.upgrades;
    if (
      upgrades &&
      !lookalikes.some((pair) => lookalikePairId(pair.a, pair.b) === lookalikePairId(bundle.concept.id, upgrades))
    )
      report('error', lookalikeFile, bundle.concept.id, `no lookalike with "${upgrades}", the entry model it upgrades`);
  }
}
// References between concepts must resolve.
const known = new Set(bundles.map((bundle) => bundle.concept.id));
for (const bundle of bundles) {
  for (const ref of [...bundle.concept.prerequisites, ...bundle.concept.related]) {
    if (!known.has(ref))
      report('error', join(conceptRoot, bundle.concept.id, 'concept.yaml'), 'related', `unknown concept "${ref}"`);
  }
}
for (const term of glossary) {
  for (const ref of term.relatedConceptIds)
    if (!known.has(ref)) report('warning', glossaryFile, term.id, `unknown concept "${ref}"`);
}

// ---- Example QA ------------------------------------------------------------------------------------------------

type QaCache = Record<string, { seeds: number[]; passed: boolean; grade?: SetupGrade | null; labs?: LabId[] }>;
const cache: QaCache = existsSync(QA_CACHE) ? (JSON.parse(readFileSync(QA_CACHE, 'utf8')) as QaCache) : {};
const nextCache: QaCache = {};
/** Per concept, the labs each QA-passed curated example builds. */
const slotLabsByConcept = new Map<string, LabId[][]>();
const overlayFor = new Map(conditions.map((condition) => [condition.id, condition.overlay]));
const modifierFor = new Map(archetypes.map((archetype) => [archetype.id, archetype.modifier]));
let generated = 0;
for (const { conceptId, slotIndex, recipe } of examplesToCheck) {
  const bundle = bundles.find((candidate) => candidate.concept.id === conceptId);
  const slot = bundle?.concept.examples[slotIndex];
  if (!bundle || !slot || !rulebook) continue;
  const overlay = overlayFor.get(slot.condition) ?? null;
  const modifier = modifierFor.get(slot.archetype) ?? null;
  // A+ models are graded, so their cache entries also depend on the grader, the rubric and the model's own
  // requirements.
  const grading = bundle.grading && gradingRubric ? bundle.grading : null;
  const gradingKey = grading
    ? [GRADER_VERSION, gradingRubric?.version, grading.upgrades, grading.requires, grading.windows]
    : [];
  const key = String(
    hashString(
      JSON.stringify([
        recipe,
        overlay,
        modifier,
        slot.seeds[0],
        GENERATOR_VERSION,
        rulebook.version,
        ...labCacheKey(ROOT, bundle, gradingRubric),
        ...gradingKey,
      ]),
    ),
  );
  let entry = cache[key];
  if (!entry) {
    // Inducement Library recipes prefer a seed that shows what they teach: the point of interest tapped by the take,
    // the decoy traded through. Other recipes keep the first seed that passes QA, as before.
    const wantsPoi = recipe.events.some((event) => event.type === 'take-liquidity' && event.poi !== null);
    const wantsDecoy = recipe.events.some((event) => event.type === 'retrace' && event.decoy);
    const shows = (labels: string[]) =>
      (!wantsPoi || labels.some((label) => label.endsWith('· POI'))) &&
      (!wantsDecoy || labels.some((label) => label.endsWith('· decoy')));
    // An A+ model's clean example is the textbook case: it prefers a seed whose setup grades A+.
    const wantsAPlus = grading !== null && slot.archetype === 'clean';
    const attempts = wantsPoi || wantsDecoy || wantsAPlus ? 10 : 4;
    const passing: number[] = [];
    let fallback: { seed: number; grade: SetupGrade | null; labs: LabId[] } | null = null;
    let grade: SetupGrade | null = null;
    let labs: LabId[] = [];
    for (let offset = 0; offset < attempts && passing.length === 0; offset++) {
      const seed = (slot.seeds[0] ?? 1) + offset * 101;
      const result = generateScenario(
        exampleRequest(
          { recipe, condition: slot.condition, archetype: slot.archetype, seed },
          { rulebook, overlays: Object.fromEntries(overlayFor), modifiers: Object.fromEntries(modifierFor) },
        ),
      );
      generated++;
      if (!result.ok || !result.value.qa.passed) continue;
      const graded = grading && gradingRubric ? gradeScenario(result.value, gradingRubric, grading) : null;
      const labels = result.value.groundTruth.annotations.map((annotation) => annotation.labels.short);
      // The Learning Lab exercises this example can be played as.
      const built = slotLabs(result.value, bundle, slot.archetype, gradingRubric);
      if (shows(labels) && (!wantsAPlus || graded?.grade === 'A+')) {
        passing.push(seed);
        grade = graded?.grade ?? null;
        labs = built;
      } else fallback ??= { seed, grade: graded?.grade ?? null, labs: built };
    }
    if (passing.length === 0 && fallback !== null) {
      passing.push(fallback.seed);
      grade = fallback.grade;
      labs = fallback.labs;
    }
    entry = { seeds: passing, passed: passing.length > 0, labs, ...(grading ? { grade } : {}) };
  }
  if (bundle.grading) bundle.grading.curated[slot.archetype] = entry.grade ?? null;
  if (entry.passed) slotLabsByConcept.set(conceptId, [...(slotLabsByConcept.get(conceptId) ?? []), entry.labs ?? []]);
  nextCache[key] = entry;
  slot.seeds = entry.passed ? entry.seeds : slot.seeds;
  slot.qaStatus = entry.passed ? 'passed' : 'failed';
  if (!entry.passed)
    report('warning', join(conceptRoot, conceptId, 'examples.yaml'), slot.archetype, 'no seed passed scenario QA');
}

// An A+ model's clean example is the textbook case: say so when none of the seeds tried grades A+.
for (const bundle of bundles) {
  const clean = bundle.grading?.curated.clean;
  if (bundle.grading && clean !== 'A+')
    report(
      'warning',
      join(conceptRoot, bundle.concept.id, 'examples.yaml'),
      'clean',
      `the clean example grades ${clean ?? 'nothing (no trade plan)'}, not A+`,
    );
}

// ---- Chart questions -------------------------------------------------------------------------------------------
// A chart question shows a curated example, so it takes that example's seed after QA has chosen it. Each A+ model
// also gets a grading question on the first curated example that does not grade A+ (the clean one if all do).

const GRADE_QUESTION_ORDER = [
  'complex',
  'messy',
  'trap',
  'advanced',
  'multi-liquidity',
  'multi-inducement',
  'multi-timeframe',
  'failed',
] as const;

function gradeExplanation(report: SetupGradeReport, rubric: GradingRubric): string {
  const label = (id: GradeFactorId) => rubric.factors.find((factor) => factor.id === id)?.label ?? id;
  const missed = report.missedGates.map(label);
  const lines = report.factors.map(
    (factor) =>
      `- **${label(factor.id)}** (${factor.met ? 'met' : factor.gate ? 'gate missed' : 'missed'}, ${factor.weight} ${factor.weight === 1 ? 'point' : 'points'}): ${factor.evidence}`,
  );
  return [
    `**${report.grade}**: ${report.score} of ${report.maxScore} points${missed.length > 0 ? `, with ${missed.length === 1 ? 'one gate' : `${missed.length} gates`} missed (${missed.join('; ')})` : ', every gate met'}.`,
    '',
    ...lines,
  ].join('\n');
}

for (const bundle of bundles) {
  const slots = new Map(bundle.concept.examples.map((slot) => [slot.archetype, slot]));
  for (const question of bundle.questions) {
    if (question.media?.type !== 'scenario') continue;
    const seed = slots.get(question.media.scenario.archetype ?? 'clean')?.seeds[0];
    if (seed !== undefined) question.media.scenario.seed = seed;
  }
  const grading = bundle.grading;
  if (!grading || !gradingRubric || !rulebook) continue;
  const archetype =
    GRADE_QUESTION_ORDER.find((candidate) => {
      const grade = grading.curated[candidate];
      return grade !== undefined && grade !== null && grade !== 'A+';
    }) ?? 'clean';
  const slot = slots.get(archetype);
  if (!slot) continue;
  const result = generateScenario(
    exampleRequest(
      { recipe: bundle.recipe, condition: slot.condition, archetype, seed: slot.seeds[0] ?? 1 },
      { rulebook, overlays: Object.fromEntries(overlayFor), modifiers: Object.fromEntries(modifierFor) },
    ),
  );
  const graded = result.ok ? gradeScenario(result.value, gradingRubric, grading) : null;
  if (!graded) {
    report('warning', join(conceptRoot, bundle.concept.id, 'examples.yaml'), archetype, 'no trade plan to grade');
    continue;
  }
  const offChart = graded.factors
    .filter(
      (factor) =>
        factor.id === 'htf-bias' ||
        factor.id === 'calendar' ||
        (factor.id === 'smt' && result.ok && result.value.correlated),
    )
    .map((factor) => factor.evidence);
  const id = `${bundle.concept.id}-q-grade`;
  // The model's own gates and window are part of the question: name them, so the grade can be read off the chart.
  const ownWindows = windowLabels(grading.windows);
  const own = [
    ...grading.requires.map(
      (factorId) => `“${gradingRubric.factors.find((factor) => factor.id === factorId)?.label ?? factorId}”`,
    ),
    ...(ownWindows.length > 0 ? [`its take in the ${ownWindows.join(' or ')}`] : []),
  ];
  const ownText = own.length > 0 ? ` This model also needs ${own.join(' and ')}.` : '';
  const stem = `Grade this setup at the entry with the house rubric.${ownText} Off the chart: ${offChart.join(' ')}`;
  const explanation = gradeExplanation(graded, gradingRubric);
  bundle.questions.push({
    id,
    type: 'grade-setup',
    status: 'published',
    version: 1,
    stem,
    media: {
      type: 'scenario',
      scenario: {
        recipeId: bundle.concept.id,
        seed: slot.seeds[0] ?? 1,
        condition: slot.condition,
        archetype,
        generatorVersion: GENERATOR_VERSION,
      },
      timeframes: [slot.primaryTimeframe],
      cursor: null,
      overlays: ['liquidity', 'pd-arrays', 'structure', 'sessions', 'events', 'notes'],
    },
    options: [],
    answer: { type: 'grade-setup', grade: graded.grade },
    tolerance: null,
    explanation,
    revealOverlays: ['delivery-path'],
    hints: [
      {
        text: 'Check the gates first: daily bias, the draw, the killzone, the liquidity taken, the shift, the location and 2 R.',
        penalty: 0.25,
      },
    ],
    tags: {
      conceptIds: [bundle.concept.id],
      archetype,
      condition: slot.condition,
      timeframe: slot.primaryTimeframe,
      classification: bundle.concept.classification.primary,
      difficulty: Math.min(5, bundle.concept.difficulty + 1) as never,
      cognitiveLevel: 'evaluate',
    },
    points: 3,
    timeLimitSec: null,
  });
  bundle.md[`question.${id}.stem`] = compile('stem', stem, join(conceptRoot, bundle.concept.id, 'questions.yaml'));
  bundle.md[`question.${id}.explanation`] = compile(
    'explanation',
    explanation,
    join(conceptRoot, bundle.concept.id, 'questions.yaml'),
  );
}

// ---- Coverage --------------------------------------------------------------------------------------------------

const rows: CoverageReport['rows'] = bundles.map((bundle) => {
  const concept = bundle.concept;
  return {
    conceptId: concept.id,
    status: concept.editorial.status,
    conditions: Object.keys(concept.conditions).length,
    archetypes: concept.examples.length,
    mtfProfiles: Object.keys(concept.mtf.profiles).length,
    questions: bundle.questions.length,
    cards: bundle.cards.length,
    missing: [
      ...MARKET_CONDITIONS.filter((condition) => !(condition in concept.conditions)).map(
        (condition) => `condition:${condition}`,
      ),
      ...EXAMPLE_ARCHETYPES.filter((archetype) => !concept.examples.some((slot) => slot.archetype === archetype)).map(
        (archetype) => `archetype:${archetype}`,
      ),
    ],
  };
});
const errors = diagnostics.filter((diagnostic) => diagnostic.severity === 'error');
const warnings = diagnostics.filter((diagnostic) => diagnostic.severity === 'warning');
const coverage: CoverageReport = {
  generatedAt: started,
  summary: {
    concepts: bundles.length,
    published: bundles.filter((bundle) => bundle.concept.editorial.status === 'published').length,
    conditionCells: {
      filled: rows.reduce((sum, row) => sum + row.conditions, 0),
      required: bundles.length * MARKET_CONDITIONS.length,
    },
    archetypeSlots: {
      filled: rows.reduce((sum, row) => sum + row.archetypes, 0),
      required: bundles.length * EXAMPLE_ARCHETYPES.length,
    },
    mtfProfiles: {
      filled: rows.reduce((sum, row) => sum + row.mtfProfiles, 0),
      required: bundles.length * TIMEFRAME_IDS.length,
    },
    questions: bundles.reduce((sum, bundle) => sum + bundle.questions.length, 0),
    templates: 0,
    cards: bundles.reduce((sum, bundle) => sum + bundle.cards.length, 0),
    errors: errors.length,
    warnings: warnings.length,
  },
  rows,
  diagnostics,
};

// ---- Write ------------------------------------------------------------------------------------------------------

const bundleById = new Map(bundles.map((bundle) => [bundle.concept.id, bundle]));
const cards: ConceptCard[] = bundles.map(({ concept, questions, cards: conceptCards }) => ({
  id: concept.id,
  slug: concept.slug,
  title: concept.title,
  aliases: concept.aliases,
  family: concept.family,
  library: libraryOfFamily(concept.family),
  domainIds: concept.domainIds,
  summary: concept.summary,
  classification: concept.classification.primary,
  hybridSequence: concept.classification.hybridSequence,
  intent: concept.classification.intent,
  probabilityTier: concept.classification.probability.authorTier,
  reliabilityTier: concept.classification.reliability.authorTier,
  volatilityRegime: concept.classification.volatilityProfile.preferredRegime,
  difficulty: concept.difficulty,
  estimatedMinutes: concept.estimatedMinutes,
  prerequisites: concept.prerequisites,
  related: concept.related,
  conditionTiers: Object.fromEntries(
    Object.entries(concept.conditions).map(([condition, behavior]) => [condition, behavior.reliabilityTier]),
  ) as ConceptCard['conditionTiers'],
  exampleCount: concept.examples.length,
  questionCount: questions.length,
  cardCount: conceptCards.length,
  labs: conceptLabs(bundleById.get(concept.id)!, slotLabsByConcept.get(concept.id) ?? []),
}));

const order = new Map<string, number>(
  [
    ...FRAMEWORK_CONCEPT_IDS,
    ...PRICE_ACTION_CONCEPT_IDS,
    ...INDUCEMENT_CONCEPT_IDS,
    ...ENTRY_MODEL_CONCEPT_IDS,
    ...A_PLUS_MODEL_CONCEPT_IDS,
  ].map((id, index) => [id, index]),
);
cards.sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999) || a.title.localeCompare(b.title));

if (rulebook && comparisons) {
  rmSync(join(OUT_CONTENT, 'concepts'), { recursive: true, force: true });
  mkdirSync(join(OUT_CONTENT, 'concepts'), { recursive: true });
  for (const bundle of bundles)
    writeFileSync(join(OUT_CONTENT, 'concepts', `${bundle.concept.id}.json`), JSON.stringify(bundle));
  // Runtime chunks for the lab player, and the lab catalogue that points to them.
  const labChunks = writeLabChunks(join(ROOT, 'public', 'generated', 'lab'), '/generated/lab', {
    contentVersion: CONTENT_VERSION,
    generatorVersion: GENERATOR_VERSION,
    inputs: scenarioInputsFrom({ rulebook, conditions, archetypes }),
    rubric: gradingRubric,
    bundles,
    cards,
  });
  const lab = labsSource
    ? labCatalog(
        labsSource,
        (key, path, text) => {
          md[key] = compile(path, text, labsFile);
        },
        labChunks,
      )
    : null;
  const playbookTemplates = compilePlaybookTemplates({
    files: yamlFiles('playbook-templates'),
    read: readYaml,
    validate: (schema, value, file) => validate(schema as never, value, file),
    report,
    compile,
    md,
    concepts: new Map(cards.map((card) => [card.id, { title: card.title, tradable: card.labs.includes('plan') }])),
  });
  // The curriculum (v1.0): every concept a lesson in one module, conditions and walkthroughs as lessons.
  const curriculumFile = join(CONTENT, 'tracks', 'curriculum.yaml');
  const curriculum = existsSync(curriculumFile)
    ? compileCurriculum({
        raw: readYaml(curriculumFile),
        file: curriculumFile,
        report,
        seedTracks: SEED_MANIFEST.tracks,
        bundles,
        conditions,
      })
    : null;
  // Runtime chunks for quizzes, flashcards, assessments and search.
  const practice = writePracticeChunks(join(ROOT, 'public', 'generated', 'practice'), '/generated/practice', {
    bundles,
    cards,
    glossary,
    lookalikes,
    conditions,
    curriculum,
    labs: labsSource?.labs.map(({ id, title, summary }) => ({ id, title, summary })) ?? [],
    pages: Object.entries(ROUTE_META)
      .filter(([id, meta]) => meta.inPalette && !ROUTES[id as keyof typeof ROUTES].includes('['))
      .map(([id, meta]) => ({
        title: meta.title,
        description: meta.description,
        href: ROUTES[id as keyof typeof ROUTES] === '/' ? '/' : `${ROUTES[id as keyof typeof ROUTES]}/`,
      })),
  });
  // Guide chunks for the artifact builder (Phase 14): teaching content, study guides and chart figures per library.
  const guides = rulebook
    ? writeGuideChunks(join(ROOT, 'public', 'generated', 'guides'), '/generated/guides', {
        bundles,
        cards,
        indexMd: md,
        lookalikes,
        rubric: gradingRubric,
        inputs: scenarioInputsFrom({ rulebook, conditions, archetypes }),
      })
    : null;
  const index: LibraryIndex = {
    contentVersion: CONTENT_VERSION,
    generatedAt: started,
    generatorVersion: GENERATOR_VERSION,
    rulebook,
    grading: gradingRubric,
    domains,
    conditions,
    archetypes,
    comparisons,
    lookalikes,
    glossary,
    concepts: cards,
    md,
    coverage,
    exampleSeeds: Object.fromEntries(
      bundles.map((bundle) => [
        bundle.concept.id,
        Object.fromEntries(bundle.concept.examples.map((slot) => [slot.archetype, slot.seeds])),
      ]),
    ),
    lab,
    playbookTemplates,
    practice,
    guides,
  };
  writeFileSync(join(OUT_CONTENT, 'index.json'), JSON.stringify(index));
  writeFileSync(QA_CACHE, JSON.stringify(nextCache));
  const manifest: ContentManifest = {
    ...SEED_MANIFEST,
    ...(curriculum ? { tracks: curriculum.tracks, modules: curriculum.modules, lessons: curriculum.lessons } : {}),
    contentVersion: CONTENT_VERSION,
    generatedAt: started,
    rulebookVersion: rulebook.version,
    generatorVersion: GENERATOR_VERSION,
    domains: domains.length > 0 ? domains : SEED_MANIFEST.domains,
    concepts: cards.map((card) => ({
      id: card.id,
      slug: card.slug,
      title: card.title,
      family: card.family,
      domainIds: card.domainIds,
      summary: card.summary,
      aliases: card.aliases,
      difficulty: card.difficulty as never,
      status: 'published',
      chunk: `concepts/${card.id}.json`,
    })),
    terms: glossary.map((term) => ({
      id: term.id,
      term: term.term,
      aliases: term.aliases,
      chunk: `glossary/${term.id[0] ?? 'a'}.json`,
    })),
    coverage: coverage.summary,
  };
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest));
  // The slice client code needs (see NavManifest): every page's JavaScript carries it, so it stays small.
  const nav: NavManifest = {
    contentVersion: manifest.contentVersion,
    tracks: manifest.tracks.map(({ id, title, summary, level, order }) => ({ id, title, summary, level, order })),
    modules: manifest.modules.map(({ id, trackId, title, order }) => ({ id, trackId, title, order })),
    concepts: manifest.concepts.map(({ id, title, family, aliases }) => ({ id, title, family, aliases })),
    terms: manifest.terms.map(({ id, term }) => ({ id, term })),
    labs: labsSource?.labs.map(({ id, title }) => ({ id, title })) ?? [],
  };
  writeFileSync(join(OUT, 'nav-manifest.json'), JSON.stringify(nav));
  if (errors.length === 0) writeFileSync(FINGERPRINT, inputs);
  else rmSync(FINGERPRINT, { force: true });
}

const seconds = ((Date.now() - started) / 1000).toFixed(1);
for (const diagnostic of [...errors, ...warnings].slice(0, 60)) {
  console.log(
    `${diagnostic.severity === 'error' ? 'ERROR' : 'warn '} ${diagnostic.file}${diagnostic.path ? ` [${diagnostic.path}]` : ''}: ${diagnostic.message}`,
  );
}
console.log(
  `content: ${bundles.length} concepts, ${coverage.summary.conditionCells.filled}/${coverage.summary.conditionCells.required} condition cells, ` +
    `${coverage.summary.archetypeSlots.filled}/${coverage.summary.archetypeSlots.required} example slots, ${coverage.summary.questions} questions, ` +
    `${coverage.summary.cards} cards, ${glossary.length} terms; ${generated} scenarios generated; ${errors.length} errors, ${warnings.length} warnings (${seconds}s)`,
);
if (errors.length > 0 && !process.argv.includes('--allow-errors')) process.exit(1);
