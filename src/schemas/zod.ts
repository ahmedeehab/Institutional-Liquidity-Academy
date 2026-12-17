/**
 * The single entry point for Zod in the app. Zod 4 compiles object parsers with `new Function`
 * unless JIT is switched off, and even its feature check trips a Content-Security-Policy that has
 * no 'unsafe-eval' (see docs/deployment.md). Every module imports Zod from here, so the setting is
 * applied before any schema is built; ESLint rejects direct imports of 'zod'.
 *
 * Use it as a namespace, `import * as z from '@/schemas/zod'`, which keeps Zod tree-shakeable
 * (re-exporting the `z` object would pull every locale into the bundle).
 */
// eslint-disable-next-line no-restricted-imports -- the one sanctioned import of Zod
import { config } from 'zod';

config({ jitless: true });

// eslint-disable-next-line no-restricted-imports -- re-exported for the rest of the app
export * from 'zod';
