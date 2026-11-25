import type { PartialItemOptions } from './item-options';

/** The loose base type of an Item. A Span has a `duration`, a Point does not. */
export interface AnyItem {
  id: string;
  /** Names the kind of Item. An adapter picks the renderer by it. */
  type?: string;
  /** Without one, the Item is in the implicit Track of a Timeline without Tracks. */
  trackId?: string;
  /** Integer time in the unit of the TimeModel. */
  start: number;
  duration?: number;
  label?: string;
  /** What may happen to this Item. It wins over its type, its Track and the Timeline. */
  options?: PartialItemOptions;
}

/** The loose base type of a Track. Tracks form a tree through `parentId`. */
export interface AnyTrack {
  id: string;
  parentId?: string;
  /** A collapsed Track hides every Track below it. */
  collapsed?: boolean;
  /** What may happen to the Items on this Track and the Tracks below it, unless one of those says otherwise. */
  itemOptions?: PartialItemOptions;
}

/** A Track that is displayed, with its level in the tree. A Timeline without Tracks has one implicit Track without a `trackId`. */
export interface VisibleTrack {
  trackId: string | undefined;
  /** 1 for a Track without a parent. */
  level: number;
}

/** The set of things the user has picked to act on. */
export interface Selection {
  kind: 'item';
  ids: readonly string[];
}

/**
 * What a Gesture would change, as the Command of the same name does. A move takes the selected Items by `delta` in time
 * and by `trackDelta` Tracks. A resize moves one edge of each selected Item that has a duration by `delta`.
 */
export type GestureChange =
  | { kind: 'move'; delta: number; trackDelta: number }
  | { kind: 'resize'; edge: 'start' | 'end'; delta: number };

/** What the split Command does: it cuts each selected Item that `at` is inside into two at that time. */
export interface SplitChange {
  kind: 'split';
  at: number;
}

/**
 * What an input in progress, such as a drag, would change, with the Items it is about. It is shown as a Preview
 * and changes no Item until it commits.
 */
export type Gesture = GestureChange & { ids: readonly string[] };

/** What keys grab of the selected Items: their start edge, their end edge, or the whole Items. */
export type GrabPart = 'start' | 'end' | 'item';

export interface Grab {
  part: GrabPart;
}

/** The one thing that keys act on. It is separate from the Selection, which follows it by default. */
export interface Focus {
  kind: 'item';
  id: string;
}
