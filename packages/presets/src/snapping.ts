import type { Plugin } from '@timelined/core';
import { defaultSnapSources } from './snap-sources';

/** The snap sources of a drag: the edges of other Items, the Playhead and the grid. */
export function snappingPlugin(): Plugin {
  return {
    name: 'snapping',
    snapSources: defaultSnapSources,
  };
}
