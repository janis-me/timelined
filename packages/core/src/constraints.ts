import { checkFinite, checkInteger } from './check';
import type { AnyItem, GestureChange, VisibleTrack } from './records';
import type { TimelineInstance } from './timeline';

/** A change for a group of Items, before it is made: the Items and what would happen to all of them. */
export type Proposal<TItem extends AnyItem = AnyItem> = GestureChange & { readonly items: readonly TItem[] };

export interface ConstraintContext<TItem extends AnyItem = AnyItem> {
  timeline: TimelineInstance<TItem>;
}

/**
 * A rule for every move of a group of Items, by a Command or by a Gesture. It returns the change unchanged,
 * a narrower one, or `null` to reject it. It cannot change which Items move, so no Item ever moves alone.
 */
export interface Constraint<TItem extends AnyItem = AnyItem> {
  /** Names the rule, so a list can replace one of the defaults. */
  key: string;
  apply(proposal: Proposal<TItem>, context: ConstraintContext<TItem>): GestureChange | null;
}

/** The Track delta that keeps a whole group of Items on Tracks. 0 when one of them is on a Track that is not visible. */
export function limitedTrackDelta(
  visibleTracks: readonly VisibleTrack[],
  group: readonly AnyItem[],
  trackDelta: number,
): number {
  if (trackDelta === 0) {
    return 0;
  }
  const indexOf = new Map(visibleTracks.map((visibleTrack, index) => [visibleTrack.trackId, index]));
  // A loop and not a spread into Math.min: a Selection can hold more Items than a call can take arguments.
  let lowest = Number.POSITIVE_INFINITY;
  let highest = Number.NEGATIVE_INFINITY;
  for (const item of group) {
    const index = indexOf.get(item.trackId);
    if (index === undefined) {
      return 0;
    }
    lowest = Math.min(lowest, index);
    highest = Math.max(highest, index);
  }
  return group.length === 0 ? 0 : Math.max(-lowest, Math.min(visibleTracks.length - 1 - highest, trackDelta));
}

/**
 * A move stops at the first and the last Track and never makes one. When one of the Items is on a Track that is not
 * visible, the Items stay on their Tracks.
 */
export function tracksConstraint(): Constraint {
  return {
    key: 'tracks',
    apply: (proposal, { timeline }) => ({
      ...proposal,
      trackDelta: limitedTrackDelta(timeline.state.visibleTracks.get(), proposal.items, proposal.trackDelta),
    }),
  };
}

export const defaultConstraints: readonly Constraint[] = [tracksConstraint()];

/** The change after every Constraint, or `null` when one of them rejected it. */
export function constrained<TItem extends AnyItem>(
  constraints: readonly Constraint<TItem>[],
  proposal: Proposal<TItem>,
  context: ConstraintContext<TItem>,
): GestureChange | null {
  let change: GestureChange = { kind: proposal.kind, delta: proposal.delta, trackDelta: proposal.trackDelta };
  for (const constraint of constraints) {
    const next = constraint.apply({ ...change, items: proposal.items }, context);
    if (!next) {
      return null;
    }
    checkFinite(`The delta from the Constraint "${constraint.key}"`, next.delta);
    checkInteger(`The Track delta from the Constraint "${constraint.key}"`, next.trackDelta);
    change = { kind: change.kind, delta: next.delta, trackDelta: next.trackDelta };
  }
  return change;
}
