import type { AnyItem } from '@timelined/core';

/** What keys grab of the selected Items: their start edge, their end edge, or the whole Items. */
export type GrabPart = 'start' | 'end' | 'item';

/** What the message about a step of keys gets, in a grab or a nudge. */
export interface StepMessageContext<TItem extends AnyItem = AnyItem> {
  /** The Items that the step moves. */
  items: readonly TItem[];
  /** The part of the Items that the step moves. A nudge moves the whole Items. */
  part: GrabPart;
  /** Where the moved part of the Item with the Focus is now. */
  time: number;
  /** The time in the format of the TimeModel. */
  formatted: string;
  /** The index of the visible Track of the Item with the Focus, from 0. */
  trackIndex: number;
  /** Whether the step went to another Track. */
  trackChanged: boolean;
}

/**
 * The texts that screen readers announce while keys edit Items. Each returns the text, and an empty text announces
 * nothing. Replace them to change the words or the language.
 */
export interface Messages<TItem extends AnyItem = AnyItem> {
  /** Keys grabbed the selected Items. `name` is the label, or else the id, of the Item with the Focus. */
  grab(context: { items: readonly TItem[]; name: string; part: GrabPart }): string;
  /** Another part of the grabbed Items was picked. */
  part(context: { part: GrabPart; time: number; formatted: string }): string;
  /** Keys moved the grabbed part, or nudged the selected Items, by a step. */
  step(context: StepMessageContext<TItem>): string;
  /** A step changed nothing, because a Constraint or the last Track stopped it. Said once until a step succeeds. */
  limit(): string;
  /** Keys dropped the grabbed Items, which commits the grab. */
  drop(context: { items: readonly TItem[] }): string;
  /** The grab was cancelled. The time is where the grabbed part is again. */
  cancel(context: { time: number; formatted: string }): string;
}

const PART_NAMES: Record<GrabPart, string> = { start: 'Start edge', end: 'End edge', item: 'Whole item' };

/** The messages in English, which the `messages` option of the grab and the editing Plugin replaces one by one. */
export const defaultMessages: Messages = {
  grab: ({ items, name }) =>
    `Grabbed ${name}${items.length > 1 ? ` and ${items.length - 1} more` : ''}. ` +
    'Arrow keys move it, [ and ] pick an edge, Enter drops, Escape cancels.',
  part: ({ part, formatted }) => `${PART_NAMES[part]}, at ${formatted}.`,
  step: ({ part, formatted, trackIndex, trackChanged }) =>
    `${part === 'end' ? 'End' : 'Start'} ${formatted}${trackChanged ? `, Track ${trackIndex + 1}` : ''}.`,
  limit: () => 'Cannot go further.',
  drop: () => 'Dropped.',
  cancel: ({ formatted }) => `Cancelled, back at ${formatted}.`,
};
