import { endOf, type Item, TimelinedError, type TimelineInstance, type VisibleTrack } from '@timelined/core';
import type { GestureChange, SplitChange } from './change';
import { checkAboveZero, checkAtMost, checkFinite, checkInteger, checkLimit, checkNotNegative } from './check';
import { itemOptionsOf } from './item-options';

/** A change of one kind for a group of Items: a `Proposal` whose kind is known. */
export type ProposalOf<TChange extends GestureChange | SplitChange, TItem extends Item = Item> = TChange & {
  readonly items: readonly TItem[];
};

/** A change for a group of Items, before it is made: the Items and what would happen to all of them. */
export type Proposal<TItem extends Item = Item> = ProposalOf<GestureChange | SplitChange, TItem>;

/** What a Constraint gets besides the Proposal. New fields may be added to the context. */
export interface ConstraintContext<TItem extends Item = Item> {
  /** The Timeline of the Items, to read other Items, the Tracks or the options of an Item. */
  timeline: TimelineInstance<TItem>;
}

/**
 * A rule for every move, resize and split of a group of Items, by a Command or by a Gesture. It returns the change
 * unchanged, a narrower one, or `null` to reject it. It cannot change which Items move, so no Item ever moves alone.
 * A rule that is only about some kinds of change returns the others unchanged.
 */
export interface Constraint<TItem extends Item = Item> {
  /** Names the rule, so a list can replace one of the defaults. */
  key: string;
  /** Returns the change to make, which must be of the kind of the Proposal, or `null`. Its Items are ignored. */
  apply(proposal: Proposal<TItem>, context: ConstraintContext<TItem>): GestureChange | SplitChange | null;
}

declare module '@timelined/core' {
  interface PluginLists<_TItem extends Item = Item> {
    /**
     * The rules for every move, resize and split of a group of Items, in order. The editing Plugin gives
     * `defaultConstraints`, which its `constraints` option replaces.
     */
    constraints: Constraint<_TItem>;
  }
}

/**
 * The Track delta that keeps a whole group of Items on Tracks. 0 when one of them is on a Track that is not visible.
 *
 * @internal Exported for its unit test only.
 */
export function limitedTrackDelta(
  visibleTracks: readonly VisibleTrack[],
  group: readonly Item[],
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

/** The Track delta that keeps a group of Items on Tracks, counting only the Items whose options let them change Track. */
export function groupTrackDelta(timeline: TimelineInstance, items: readonly Item[], trackDelta: number): number {
  return limitedTrackDelta(
    timeline.state.visibleTracks.get(),
    items.filter(item => itemOptionsOf(timeline, item.id).trackChangeable),
    trackDelta,
  );
}

/**
 * A move stops at the first and the last Track and never makes one. When one of the Items is on a Track that is not
 * visible, the Items stay on their Tracks. Items whose options keep them on their Track do not count.
 */
export function tracksConstraint(): Constraint {
  return {
    key: 'tracks',
    apply: (proposal, { timeline }) =>
      proposal.kind === 'move'
        ? { ...proposal, trackDelta: groupTrackDelta(timeline, proposal.items, proposal.trackDelta) }
        : proposal,
  };
}

/**
 * A resize keeps every Item between `min` and `max` long, in the unit of the TimeModel: the Item that reaches a limit
 * first stops the group. An Item that is outside the limits already is not made longer or shorter to reach them.
 * A split is rejected when one of its parts would be shorter than `min`. `min` is 1 without it, so the start stays
 * before the end.
 */
export function durationConstraint({
  min = 1,
  max = Number.POSITIVE_INFINITY,
}: {
  min?: number | undefined;
  max?: number | undefined;
} = {}): Constraint {
  checkNotNegative('The min of durationConstraint', min);
  // Infinity is no limit, and NaN would make every resize fail later.
  checkAboveZero('The max of durationConstraint', max);
  checkAtMost('The min of durationConstraint', min, 'its max', max);
  return {
    key: 'duration',
    apply(proposal) {
      if (proposal.kind === 'split') {
        const { at } = proposal;
        // An Item that an earlier Constraint moved `at` out of is not cut, so it has no parts to check.
        const tooShort = proposal.items.some(({ start, duration }) => {
          const end = start + (duration ?? 0);
          return duration !== undefined && start < at && at < end && Math.min(at - start, end - at) < min;
        });
        return tooShort ? null : proposal;
      }
      if (proposal.kind !== 'resize') {
        return proposal;
      }
      // The duration grows by the delta at the end, and shrinks by it at the start.
      const sign = proposal.edge === 'end' ? 1 : -1;
      let lowest = Number.NEGATIVE_INFINITY;
      let highest = Number.POSITIVE_INFINITY;
      for (const { duration } of proposal.items) {
        if (duration !== undefined) {
          const shrink = (min - duration) * sign;
          const grow = (max - duration) * sign;
          lowest = Math.max(lowest, Math.min(shrink, grow));
          highest = Math.min(highest, Math.max(shrink, grow));
        }
      }
      // A limit on the other side of 0 would move an edge the other way: such an Item only keeps its duration.
      return { ...proposal, delta: Math.min(Math.max(proposal.delta, Math.min(lowest, 0)), Math.max(highest, 0)) };
    },
  };
}

/**
 * A move and a resize keep every Item between `start` and `end`, in the unit of the TimeModel: the Item that reaches
 * a bound first stops the group. `start` is 0 without it, and there is no `end` without it; an infinity is no bound.
 * An Item that is outside the bounds already may move toward them, but not further out. As every Constraint, it holds
 * for the Commands and the Gestures that move and resize; a Transaction of code can still write any time.
 */
export function boundsConstraint({
  start: startOption = 0,
  end: endOption = Number.POSITIVE_INFINITY,
}: {
  start?: number | undefined;
  end?: number | undefined;
} = {}): Constraint {
  // An infinity of either sign is no bound on its side.
  const start = startOption === Number.POSITIVE_INFINITY ? Number.NEGATIVE_INFINITY : startOption;
  const end = endOption === Number.NEGATIVE_INFINITY ? Number.POSITIVE_INFINITY : endOption;
  checkLimit('The start of boundsConstraint', start);
  checkLimit('The end of boundsConstraint', end);
  checkAtMost('The start of boundsConstraint', start, 'its end', end);
  return {
    key: 'bounds',
    apply(proposal) {
      if (proposal.kind === 'split') {
        return proposal;
      }
      const movesStart = proposal.kind === 'move' || proposal.edge === 'start';
      const movesEnd = proposal.kind === 'move' || proposal.edge === 'end';
      // The earliest and the latest edge that the change moves. A loop and not a spread into Math.min: a Selection can
      // hold more Items than a call can take arguments.
      let first = Number.POSITIVE_INFINITY;
      let last = Number.NEGATIVE_INFINITY;
      for (const item of proposal.items) {
        const itemEnd = endOf(item);
        first = Math.min(first, movesStart ? item.start : itemEnd);
        last = Math.max(last, movesEnd ? itemEnd : item.start);
      }
      // An edge that is outside already may move toward the bounds, and must not go past the other one.
      const lowest = Math.min(start - first, 0);
      const highest = Math.max(end - last, 0);
      return { ...proposal, delta: Math.min(Math.max(proposal.delta, lowest), highest) };
    },
  };
}

/**
 * The Constraints of the editing Plugin, in this order: `tracksConstraint()`, `durationConstraint()` and
 * `boundsConstraint()`, each without options. A Constraint with the key of one of them replaces it in place.
 */
export const defaultConstraints: readonly Constraint[] = [tracksConstraint(), durationConstraint(), boundsConstraint()];

/** The change after every Constraint, or `null` when one of them rejected it. */
export function constrained<TItem extends Item, TChange extends GestureChange | SplitChange>(
  constraints: readonly Constraint<TItem>[],
  proposal: ProposalOf<TChange, TItem>,
  context: ConstraintContext<TItem>,
): TChange | null {
  const { items } = proposal;
  let change = changeOf(proposal);
  for (const constraint of constraints) {
    const next = constraint.apply({ ...change, items }, context);
    if (!next) {
      return null;
    }
    change = narrowed(constraint.key, change, next);
  }
  // `narrowed` throws for a change of another kind.
  return change as TChange;
}

/** The change alone, without the Items of a Proposal. */
function changeOf(proposal: GestureChange | SplitChange): GestureChange | SplitChange {
  switch (proposal.kind) {
    case 'move':
      return { kind: 'move', delta: proposal.delta, trackDelta: proposal.trackDelta };
    case 'resize':
      return { kind: 'resize', edge: proposal.edge, delta: proposal.delta };
    case 'split':
      return { kind: 'split', at: proposal.at };
  }
}

/** The numbers of what a Constraint returned. The rest, such as the edge, stays as it was. */
function narrowed(
  key: string,
  change: GestureChange | SplitChange,
  next: GestureChange | SplitChange,
): GestureChange | SplitChange {
  if (change.kind === 'split' && next.kind === 'split') {
    checkFinite(`The time from the Constraint "${key}"`, next.at);
    return { ...change, at: next.at };
  }
  if (change.kind === 'resize' && next.kind === 'resize') {
    checkFinite(`The delta from the Constraint "${key}"`, next.delta);
    return { ...change, delta: next.delta };
  }
  if (change.kind === 'move' && next.kind === 'move') {
    checkFinite(`The delta from the Constraint "${key}"`, next.delta);
    checkInteger(`The Track delta from the Constraint "${key}"`, next.trackDelta);
    return { ...change, delta: next.delta, trackDelta: next.trackDelta };
  }
  throw new TimelinedError(
    'invalid-argument',
    `The Constraint "${key}" has to return a change of the kind "${change.kind}", and returned "${next.kind}".`,
  );
}
