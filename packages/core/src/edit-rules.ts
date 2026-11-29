import { changed, takesChange } from './change';
import { checkFinite, checkInteger } from './check';
import { constrained, limitedTrackDelta } from './constraints';
import type { AnyItem, GestureChange, SplitChange } from './records';
import type { TimelineInstance } from './timeline';
import type { TransactionWriter } from './transaction';

/**
 * The selected Items whose options let them take a move or a resize: the group of that change. Every Gesture and
 * Command that moves or resizes the selected Items starts from it, so they agree on which Items change.
 */
export function itemsTaking(timeline: TimelineInstance, change: GestureChange): AnyItem[] {
  return timeline.state.selection
    .get()
    .ids.flatMap(id => timeline.getItem(id) ?? [])
    .filter(item => takesChange(item, timeline.getItemOptions(item.id), change));
}

/**
 * A change after the Constraints of the Timeline, for a group of Items, or `null` when one of them rejected it. The
 * Items of a move that change Track stay on the Tracks as a group, also without the tracks Constraint: no Item of the
 * group moves alone. A drag, a key or the code of an app calls it the same way, so all of them follow the same rules.
 */
export function constrain<TChange extends GestureChange | SplitChange>(
  timeline: TimelineInstance,
  proposal: TChange & { readonly items: readonly AnyItem[] },
): TChange | null {
  if (proposal.kind !== 'split') {
    checkFinite('The delta of a change', proposal.delta);
  }
  if (proposal.kind === 'move') {
    checkInteger('The Track delta of a change', proposal.trackDelta);
  }
  const next = constrained(timeline.state.config.get().constraints, proposal, { timeline });
  if (next?.kind !== 'move' || next.trackDelta === 0) {
    return next;
  }
  const trackDelta = limitedTrackDelta(
    timeline.state.visibleTracks.get(),
    proposal.items.filter(item => timeline.getItemOptions(item.id).trackChangeable),
    next.trackDelta,
  );
  return trackDelta === next.trackDelta ? next : { ...next, trackDelta };
}

/**
 * The write of a move or a resize of some Items, for `setPreview` or `transact`. Each Item is read from the draft, so
 * the change builds on the Items as the write finds them, which for controlled Items is what the owner was last told.
 * An Item that may not change its Track moves in time only. It does not check the Constraints: `constrain` first.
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
      if (item) {
        const own =
          // An Item that only the owner of controlled Items knows yet has the options of every Item.
          change.kind === 'move' &&
          change.trackDelta !== 0 &&
          timeline.getItem(id) !== undefined &&
          !timeline.getItemOptions(id).trackChangeable
            ? { ...change, trackDelta: 0 }
            : change;
        tx.updateItem(id, changed(visibleTracks, item, own));
      }
    }
  };
}
