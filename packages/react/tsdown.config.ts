import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts', 'src/plugins.ts', 'src/presets.ts'],
  format: 'esm',
  platform: 'browser',
  dts: true,
  // A warning fails the build, and so does a problem that publint or attw finds in the packed package.
  failOnWarn: true,
  publint: true,
  // attw resolves JavaScript and types only, so it cannot resolve the stylesheet.
  attw: { level: 'error', excludeEntrypoints: ['./base.css'] },
});
