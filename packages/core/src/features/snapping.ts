import type { Plugin } from '../plugins';
import { defaultSnapSources } from '../snapping';

/** The snap sources of a drag: the edges of other Items, the Playhead and the grid. */
export function snappingPlugin(): Plugin {
  return {
    name: 'snapping',
    snapSources: defaultSnapSources,
  };
}
