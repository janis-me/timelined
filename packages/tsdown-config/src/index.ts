import { defineConfig, type UserConfig } from 'tsdown';

export function defineLibraryConfig(config: Pick<UserConfig, 'entry' | 'platform'>): UserConfig {
  return defineConfig({
    format: 'esm',
    dts: true,
    failOnWarn: true,
    publint: true,
    attw: { level: 'error', excludeEntrypoints: [/\.css$/] },
    ...config,
  });
}
