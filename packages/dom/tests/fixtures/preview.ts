import type { TimelineInstance } from '@timelined/core';
import type { GestureChange } from '@timelined/plugins';
import { constrain, itemsTaking, writeChange } from '@timelined/plugins';

/**
 * Shows a move or a resize of the selected Items as a Preview, as a drag of the editing Plugin does: the Items that can
 * take it, the change after the Constraints, and `setPreview` with its write. Does nothing when no Item can take the
 * change or a Constraint rejects it.
 */
export function showChange(timeline: TimelineInstance, change: GestureChange): void {
  const items = itemsTaking(timeline, change);
  const next = items.length > 0 ? constrain(timeline, { ...change, items }) : null;
  if (!next) {
    return;
  }
  const ids = items.map(item => item.id);
  timeline.setPreview({ ids, write: writeChange(timeline, ids, next), meta: { source: 'user', command: change.kind } });
}
