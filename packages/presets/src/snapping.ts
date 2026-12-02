import { applyListOption, type ListOption, type Plugin } from '@timelined/core';
import { defaultSnapSources, type SnapSource } from './snap-sources';

/**
 * The snap sources of a drag: the edges of other Items, the Playhead and the grid. `sources` replaces
 * `defaultSnapSources`, or a function gets them and returns the list to use. Whether a View snaps, and from how far,
 * are options of the View.
 */
export function snappingPlugin({ sources }: { sources?: ListOption<SnapSource> } = {}): Plugin {
  return {
    name: 'snapping',
    lists: { snapSources: applyListOption(sources, defaultSnapSources) },
  };
}
