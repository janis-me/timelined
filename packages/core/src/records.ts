import type { PartialItemOptions } from './item-options';
import type { OrderKey } from './order';

/**
 * The base type of an Item, which an app extends with its own fields: `interface Clip extends Item { src: string }`. A
 * Span has a `duration`, a Point does not.
 */
export interface Item {
  id: string;
  /** Names the kind of Item. An adapter picks the renderer by it. */
  type?: string;
  /** Without one, the Item is in the implicit Track of a Timeline without Tracks. */
  trackId?: string;
  /** Integer time in the unit of the TimeModel. */
  start: number;
  /** Integer time in the unit of the TimeModel. Without one, the Item is a Point. */
  duration?: number;
  /** The name of the Item for people, such as in what a screen reader says. */
  label?: string;
  /** What may happen to this Item. It wins over its type, its Track and the Timeline. */
  options?: PartialItemOptions;
}

/** The time where an Item ends: its start plus its duration, or its start for a Point. */
export function endOf(item: Item): number {
  return item.start + (item.duration ?? 0);
}

/** Whether an Item is on a Track and touches the time from `start` to `end`, both included. */
export function touches(item: Item, trackId: string | undefined, start: number, end: number): boolean {
  return item.trackId === trackId && item.start <= end && endOf(item) >= start;
}

/** Sorts Items by start, and Items with the same start by id, so the order does not depend on the order of records. */
export function byTime(a: Item, b: Item): number {
  return a.start - b.start || Number(a.id > b.id) - Number(a.id < b.id);
}

/** The base type of a Track, which an app extends with its own fields as an Item. Tracks form a tree through `parentId`. */
export interface Track {
  id: string;
  /** The Track that this one is below. Without one, the Track is at the top level. */
  parentId?: string;
  /** A collapsed Track hides every Track below it. */
  collapsed?: boolean;
  /**
   * Where the Track is among its siblings. The Timeline gives one to a Track that it adds without one, or that moves to
   * another parent, so the place of a Track survives an undo or a copy of the document. Tracks without one come after
   * those with one, in the order of the records: an undo puts such a Track back last. So the Timeline gives no key to a
   * Track among siblings without one, as it would put the Track above them.
   */
  order?: OrderKey;
  /** What may happen to the Items on this Track and the Tracks below it, unless one of those says otherwise. */
  itemOptions?: PartialItemOptions;
}

/** A Track that is displayed, with its level in the tree. A Timeline without Tracks has one implicit Track without a `trackId`. */
export interface VisibleTrack {
  trackId: string | undefined;
  /** 1 for a Track without a parent. */
  level: number;
  /** For a Track with Tracks below it: whether they are shown, as it is not collapsed. Without them, not there. */
  expanded?: boolean;
}

/** The set of things the user has picked to act on. */
export interface Selection {
  kind: 'item';
  ids: readonly string[];
}

/** The one thing that keys act on. It is separate from the Selection, which follows it by default. */
export interface Focus {
  kind: 'item';
  id: string;
}
