import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // One project per package, named after it (`--project @timelined/core`).
    projects: ['packages/*'],
    reporters: [['verbose', { summary: true }]],
    coverage: {
      provider: 'v8',
      // Only the source of the packages: without `include`, the report also lists every test fixture that ran.
      include: ['packages/*/src/**/*.{ts,tsx}'],
      // What each package has now, rounded down: a change may raise them, never lower them.
      thresholds: {
        'packages/core/src/**': { lines: 99.5, statements: 99.5, branches: 97.5, functions: 99.7 },
        'packages/dom/src/**': { lines: 98.8, statements: 98.8, branches: 93, functions: 100 },
        'packages/plugins/src/**': { lines: 99.2, statements: 99.2, branches: 95.1, functions: 99.4 },
        'packages/presets/src/**': { lines: 100, statements: 100, branches: 100, functions: 100 },
        'packages/react/src/**': { lines: 96.9, statements: 97.3, branches: 91.3, functions: 98.7 },
      },
    },
  },
});
