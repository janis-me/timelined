import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // One project per package, named after it (`--project @timelined/core`).
    projects: ['packages/*'],
    reporters: [['verbose', { summary: true }]],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.{ts,tsx}'],
      exclude: ['packages/tsdown-config/**'],
      thresholds: {
        'packages/core/src/**': { lines: 100, statements: 100, branches: 99.4, functions: 100 },
        'packages/dom/src/**': { lines: 100, statements: 100, branches: 99.1, functions: 100 },
        'packages/plugins/src/**': { lines: 99.8, statements: 99.8, branches: 99.1, functions: 100 },
        'packages/presets/src/**': { lines: 100, statements: 100, branches: 100, functions: 100 },
        'packages/react/src/**': { lines: 99.4, statements: 99.5, branches: 97.5, functions: 100 },
      },
    },
  },
});
