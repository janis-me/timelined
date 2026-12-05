import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  format: 'esm',
  platform: 'neutral',
  dts: true,
  // A warning fails the build, and so does a problem that publint or attw finds in the packed package.
  failOnWarn: true,
  publint: true,
  attw: { level: 'error' },
});
