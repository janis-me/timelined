import { applyListOption, type ListOption, type Plugin } from '@timelined/core';
import { checkNotNegative } from './check';
import type { DragModifier } from './drag-modifiers';
import { defaultSnapSources, type SnapSource, snapped } from './snap-sources';

/** `px` when the options give none. */
const DEFAULT_PX = 8;

/** The options of `snappingPlugin`. */
export interface SnappingOptions {
  /** Replaces `defaultSnapSources`, or a function gets them and returns the list to use. */
  sources?: ListOption<SnapSource>;
  /** How close on screen an edge that moves has to come to a time to snap to it, in px. 8 without it. */
  px?: number | undefined;
}

/**
 * Snaps a pointer drag to the times of the snap sources: by default the edges of other Items, the Playhead and the
 * grid. The Mod key turns snapping off while it is held.
 */
export function snappingPlugin({ sources, px = DEFAULT_PX }: SnappingOptions = {}): Plugin {
  checkNotNegative('px', px);
  const snap: DragModifier = {
    key: 'snap',
    modify(change, { timeline, view, items, mod }) {
      // As in tldraw.
      if (mod) {
        return { change };
      }
      const reach = px / view.state.viewport.get().zoom;
      const result = snapped(timeline.state.config.get().lists.snapSources ?? [], change, reach, {
        timeline,
        view,
        items,
      });
      return result.snap ? { change: result.change, snap: result.snap } : { change };
    },
  };
  return {
    name: 'snapping',
    lists: { snapSources: applyListOption(sources, defaultSnapSources), dragModifiers: [snap] },
  };
}
