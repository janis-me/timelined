import { defineLibraryConfig } from '@timelined/tsdown-config';

export default defineLibraryConfig({
  entry: ['src/index.ts', 'src/plugins.ts', 'src/presets.ts'],
  platform: 'browser',
});
