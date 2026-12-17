import js from '@eslint/js';
import eslintReact from '@eslint-react/eslint-plugin';
import nextPlugin from '@next/eslint-plugin-next';
import { defineConfig, globalIgnores } from 'eslint/config';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Layering rules (Blueprint §1.1). Each entry forbids imports that would break the arrows:
 * engines stay framework-free, the data layer never touches UI, and features never import each other.
 */
// Zod is imported only through src/schemas/zod.ts, which turns off its eval-based JIT.
const ZOD_THROUGH_WRAPPER = {
  regex: '^zod(/.*)?$',
  message: "Import z from '@/schemas/zod': it disables Zod's eval-based JIT so the app runs under a strict CSP.",
};

const layer = (files, patterns, message) => ({
  files,
  rules: {
    'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }, ZOD_THROUGH_WRAPPER] }],
  },
});

export default defineConfig([
  globalIgnores([
    '.next/**',
    'out/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    'public/generated/**',
    'src/generated/**',
    'next-env.d.ts',
  ]),

  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['**/*.mjs', '**/*.cjs'],
    extends: [tseslint.configs.disableTypeChecked],
  },

  {
    files: ['src/**/*.tsx', 'tests/**/*.tsx'],
    extends: [eslintReact.configs['recommended-type-checked'], jsxA11y.configs.recommended],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest']],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { '@next/next': nextPlugin },
    rules: { ...nextPlugin.configs.recommended.rules, ...nextPlugin.configs['core-web-vitals'].rules },
  },

  layer(
    ['src/engines/**'],
    [
      'react',
      'react-dom',
      'next',
      'next/*',
      'dexie',
      'dexie-*',
      'zod',
      'zustand',
      'zustand/*',
      '@/db/*',
      '@/db',
      '@/schemas',
      '@/schemas/*',
      '@/stores',
      '@/stores/*',
      '@/features/*',
      '@/components/*',
      '@/app/*',
      '@/lib/*',
      '@/config/*',
      '@/chart-engine',
      '@/chart-engine/*',
    ],
    'Engines are framework-free (Blueprint §1.1): they may import only other engines.',
  ),
  layer(
    ['src/db/**', 'src/content-runtime/**', 'src/schemas/**', 'src/workers/**'],
    ['react', 'react-dom', 'next/*', '@/features/*', '@/components/*', '@/app/*', '@/stores', '@/stores/*'],
    'The data and platform layers never import UI or stores.',
  ),
  layer(
    ['src/features/**'],
    ['@/features/*', '@/app/*'],
    'Features never import each other or the app layer; use the event bus or shared stores.',
  ),
  layer(
    ['src/components/**', 'src/lib/**', 'src/stores/**', 'src/config/**'],
    ['@/features/*', '@/app/*'],
    'Shared code never imports features or routes.',
  ),

  {
    files: ['src/app/**', 'src/chart-engine/**', 'src/sw/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [ZOD_THROUGH_WRAPPER] }] },
  },

  // Code that can end up in the browser never imports build-time modules (they read files with node:fs) or the
  // full content manifest (every page would carry it). Pages read the data and pass it down; type imports are fine.
  {
    files: [
      'src/components/**',
      'src/lib/**',
      'src/stores/**',
      'src/workers/**',
      'src/chart-engine/**',
      'src/features/*/components/**',
      'src/features/*/hooks/**',
      'src/features/*/lib/**',
    ],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            ...['@/content-runtime', '@/content-runtime/catalog', '@/generated/manifest.json'].map((name) => ({
              name,
              allowTypeImports: true,
              message: 'The full content manifest stays out of client bundles: use @/content-runtime/nav-catalog.',
            })),
            {
              // Through the barrel, any value import brings the whole setup grader into the page (4 to 6 KB).
              name: '@/engines/grading',
              allowTypeImports: true,
              message:
                'Import by file: @/engines/grading/types for vocabulary, /bands for gradeFromFactors, /grade only in code loaded on demand.',
            },
            {
              // The simulator's engines are imported by file too: each page takes the parts it uses (v0.10.1 review).
              name: '@/engines/execution',
              allowTypeImports: true,
              message:
                'Import by file: the barrel brings the whole execution engine (commands, fills, rules) into the page.',
            },
            {
              name: '@/engines/evaluation',
              allowTypeImports: true,
              message: 'Import by file: the barrel brings the debrief and the process scoring into the page.',
            },
            {
              name: '@/engines/journal',
              allowTypeImports: true,
              message:
                'Import by file: the barrel brings capture, import, export and review code into every journal page.',
            },
            {
              // The playbook engine's scanner and readings pull in the execution engine's market and the grader's
              // measurements; pages take the parts they use, and the scan loads on demand (Phase 12).
              name: '@/engines/playbook',
              allowTypeImports: true,
              message:
                'Import by file: /types, /registry, /tree, /describe, /validate, /evaluate for the builder; /scan, /reading and /trade only in code loaded on demand.',
            },
            {
              // The progress engine's journal statistics pull in the journal engine; each view takes what it shows.
              name: '@/engines/progress',
              allowTypeImports: true,
              message:
                'Import by file: /types, /dates, /activity for streaks; the statistics modules only in the views that show them.',
            },
            {
              name: '@/engines/importers',
              allowTypeImports: true,
              message:
                'Import by file: the barrel brings the CSV parser and Papa Parse. Pages use /options and /storage; the parser runs in the import worker.',
            },
          ],
          patterns: [
            {
              group: ['**/*.server', '**/server'],
              allowTypeImports: true,
              message: 'Server-only module: read the data in the page (or features/*/server.ts) and pass it down.',
            },
          ],
        },
      ],
    },
  },

  {
    files: ['tests/**', 'scripts/**', '*.config.*'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-console': 'off',
    },
  },
]);
