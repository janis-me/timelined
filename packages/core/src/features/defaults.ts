import type { Plugin } from '../plugins';
import { editingPlugin } from './editing';
import { focusPlugin } from './focus';
import { grabPlugin } from './grab';
import { playbackPlugin } from './playback';
import { selectionPlugin } from './selection';
import { snappingPlugin } from './snapping';

/**
 * The behavior of the core, by feature, built on the public API of a Timeline. An app leaves one out, or puts its own
 * in its place by giving it the same name, with the `plugins` option.
 */
export const defaultPlugins: readonly Plugin[] = [
  selectionPlugin,
  focusPlugin,
  editingPlugin,
  grabPlugin,
  playbackPlugin,
  snappingPlugin,
];
