import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts', 'src/presets.ts'],
  format: 'esm',
  platform: 'browser',
  dts: true,
});
