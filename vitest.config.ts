import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// One project per package with a `tests/` folder, named after the package (`--project @timelined/core`). A package's
// own `vitest.config.ts` is the base of its project.
const packages = readdirSync('packages')
  .map(name => `packages/${name}`)
  .filter(dir => existsSync(`${dir}/tests`) && existsSync(`${dir}/package.json`));

export default defineConfig({
  test: {
    projects: packages.map(dir => ({
      ...(existsSync(`${dir}/vitest.config.ts`) ? { extends: `./${dir}/vitest.config.ts` } : {}),
      root: dir,
      test: {
        name: JSON.parse(readFileSync(`${dir}/package.json`, 'utf8')).name,
        include: ['tests/**/*.test.ts'],
      },
    })),
    reporters: [['verbose', { summary: true }]],
    coverage: {
      provider: 'v8',
    },
  },
});
