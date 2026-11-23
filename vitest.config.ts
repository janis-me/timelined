import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // One project per package, named after it (`--project @timelined/core`).
    projects: ['packages/*'],
    reporters: [['verbose', { summary: true }]],
    coverage: { provider: 'v8' },
  },
});
