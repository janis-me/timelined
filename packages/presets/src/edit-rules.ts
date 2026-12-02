import type { AnyItem, TimelineInstance, TransactionWriter } from '@timelined/core';
import type { GestureChange, SplitChange } from './change';
import { changed, takesChange } from './change';
import { checkFinite, checkInteger } from './check';
import type { ProposalOf } from './constraints';
import { constrained, groupTrackDelta } from './constraints';
import { itemOptionsOf } from './item-options';
import type { GrabPart } from './messages';

/** The Items of the Selection, in its order. An id that is not an Item, or not yet, is left out. */
export function selectedItems(timeline: TimelineInstance): AnyItem[] {
  return timeline.state.selection.get().ids.flatMap(id => timeline.getItem(id) ?? []);
}

/**
 * The selected Items whose options let them take a move or a resize: the group of that change. Every Gesture and
 * Command that moves or resizes the selected Items starts from it, so they agree on which Items change.
 */
export function itemsTaking(timeline: TimelineInstance, change: GestureChange): AnyItem[] {
  return selectedItems(timeline).filter(item => takesChange(item, itemOptionsOf(timeline, item.id), change));
}

/** The change that a Gesture on a part of the Items starts from: a move of the whole Items, or a resize of an edge. */
export function startChange(part: GrabPart): GestureChange {
  return part === 'item' ? { kind: 'move', delta: 0, trackDelta: 0 } : { kind: 'resize', edge: part, delta: 0 };
}

/**
 * A change after the Constraints of the Timeline, for a group of Items, or `null` when one of them rejected it. The
 * Items of a move that change Track stay on the Tracks as a group, also without the tracks Constraint: no Item of the
 * group moves alone. A drag, a key or the code of an app calls it the same way, so all of them follow the same rules.
 */
export function constrain<TChange extends GestureChange | SplitChange>(
  timeline: TimelineInstance,
  proposal: ProposalOf<TChange>,
): TChange | null {
  if (proposal.kind !== 'split') {
    checkFinite('The delta of a change', proposal.delta);
  }
  if (proposal.kind === 'move') {
    checkInteger('The Track delta of a change', proposal.trackDelta);
  }
  const next = constrained(timeline.state.config.get().lists.constraints ?? [], proposal, { timeline });
  if (next?.kind !== 'move' || next.trackDelta === 0) {
    return next;
  }
  const trackDelta = groupTrackDelta(timeline, proposal.items, next.trackDelta);
  return trackDelta === next.trackDelta ? next : { ...next, trackDelta };
}

/**
 * The change of a group for one of its Items: an Item whose options keep it on its Track moves in time only. An id that
 * only the owner of controlled Items knows yet has the options of every Item, so it takes the whole change.
 */
export function changeForItem(timeline: TimelineInstance, id: string, change: GestureChange): GestureChange {
  return change.kind === 'move' &&
    change.trackDelta !== 0 &&
    timeline.getItem(id) !== undefined &&
    !itemOptionsOf(timeline, id).trackChangeable
    ? { ...change, trackDelta: 0 }
    : change;
}

/**
 * The write of a move or a resize of some Items, for `setPreview` or `transact`. Each Item is read from the draft, so
 * the change builds on the Items as the write finds them, which for controlled Items is what the owner was last told.
 * An Item that may not change its Track moves in time only. An Item whose options no longer take the change, as when
 * they changed during a drag, stays as it is: the write runs again for each Preview and for the commit. It does not
 * check the Constraints: `constrain` first.
 */
export function writeChange(
  timeline: TimelineInstance,
  ids: readonly string[],
  change: GestureChange,
): (tx: TransactionWriter) => void {
  return tx => {
    const visibleTracks = timeline.state.visibleTracks.get();
    for (const id of ids) {
      const item = tx.getItem(id);
      // The options are known for Items that are committed. An Item that this Transaction added takes the change.
      const takes =
        item && (timeline.getItem(id) === undefined || takesChange(item, itemOptionsOf(timeline, id), change));
      if (takes) {
        tx.updateItem(id, changed(visibleTracks, item, changeForItem(timeline, id, change)));
      }
    }
  };
}
