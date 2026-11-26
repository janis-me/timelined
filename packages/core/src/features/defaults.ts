import type { Plugin } from '../plugins';
import { editingPlugin } from './editing';
import { focusPlugin } from './focus';
import { grabPlugin } from './grab';
import { playbackPlugin } from './playback';
import { type SelectionRange, selectionPlugin } from './selection';
import { snappingPlugin } from './snapping';

/**
 * The behavior of the core, by feature, built on the public API of a Timeline: new Plugin objects on each call. A new
 * object is a new Plugin, whose setup runs again and whose state starts over, so call it once, not in a render. The
 * `plugins` option as a function gets the defaults of the Timeline, which also follow its `selectionRange` option; a
 * list from this function takes the range given here instead.
 */
export function defaultPlugins({ selectionRange }: { selectionRange?: SelectionRange } = {}): Plugin[] {
  return [
    selectionPlugin(selectionRange ? { range: selectionRange } : {}),
    focusPlugin(),
    editingPlugin(),
    grabPlugin(),
    playbackPlugin(),
    snappingPlugin(),
  ];
}
