import { defineConfig } from 'relizy';

export default defineConfig({
  monorepo: {
    versionMode: 'selective',
    packages: ['packages/*'],
  },
  changelog: {
    includeCommitBody: false,
  },
  publish: {
    access: 'public',
    registry: 'https://registry.npmjs.org/',
    buildCmd: 'pnpm build',
  },
});
