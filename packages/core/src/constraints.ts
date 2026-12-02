import type { AnyItem, GestureChange, SplitChange } from './records';
import type { TimelineInstance } from './timeline';

/** A change of one kind for a group of Items: a `Proposal` whose kind is known. */
export type ProposalOf<TChange extends GestureChange | SplitChange, TItem extends AnyItem = AnyItem> = TChange & {
  readonly items: readonly TItem[];
};

/** A change for a group of Items, before it is made: the Items and what would happen to all of them. */
export type Proposal<TItem extends AnyItem = AnyItem> = ProposalOf<GestureChange | SplitChange, TItem>;

/** What a Constraint gets besides the Proposal. New fields may be added to the context. */
export interface ConstraintContext<TItem extends AnyItem = AnyItem> {
  /** The Timeline of the Items, to read other Items, the Tracks or the options of an Item. */
  timeline: TimelineInstance<TItem>;
}

/**
 * A rule for every move, resize and split of a group of Items, by a Command or by a Gesture. It returns the change
 * unchanged, a narrower one, or `null` to reject it. It cannot change which Items move, so no Item ever moves alone.
 * A rule that is only about some kinds of change returns the others unchanged.
 */
export interface Constraint<TItem extends AnyItem = AnyItem> {
  /** Names the rule, so a list can replace one of the defaults. */
  key: string;
  /** Returns the change to make, which must be of the kind of the Proposal, or `null`. Its Items are ignored. */
  apply(proposal: Proposal<TItem>, context: ConstraintContext<TItem>): GestureChange | SplitChange | null;
}
