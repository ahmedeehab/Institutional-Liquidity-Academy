import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const alias = { '@': fileURLToPath(new URL('./src', import.meta.url)) };

export default defineConfig({
  resolve: { alias },
  // tsconfig keeps JSX as-is for Next.js; tests compile it with the automatic React runtime.
  oxc: { jsx: { runtime: 'automatic', importSource: 'react' } },
  test: {
    setupFiles: ['tests/setup/indexeddb.ts'],
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['tests/unit/**/*.test.ts'], environment: 'node' },
      },
      {
        extends: true,
        test: {
          name: 'component',
          include: ['tests/component/**/*.test.tsx'],
          environment: 'happy-dom',
          setupFiles: ['tests/setup/dom.ts'],
        },
      },
    ],
  },
});
