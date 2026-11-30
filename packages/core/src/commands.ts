import type { AnyItem, GrabPart } from './records';
import type { TimelineInstance } from './timeline';
import type { View } from './view';

/** The argument of each Command of the core, by name. `undefined` means the Command takes none. */
export interface BaselineCommands {
  select: { ids: readonly string[] };
  clearSelection: undefined;
  /** Selects every Item. */
  selectAll: undefined;
  /**
   * Adds the Item with the Focus to the Selection, or takes it out when it is selected. An Item that it adds is the
   * anchor of the next range.
   */
  toggleSelection: undefined;
  /**
   * Selects the range from the anchor to an Item, the Item with the Focus without `to`, in place of the range that went
   * from the same anchor before. The anchor is the Item that a plain click, a plain arrow key or `toggleSelection` last
   * selected. Without one, it selects the Item alone. The range comes from the `range` option of `selectionPlugin`.
   */
  selectRange: { to?: string };
  /** Removes the selected Items, in one Transaction. */
  remove: undefined;
  /**
   * Moves the selected Items, in one Transaction: by `delta` in time, in the unit of the TimeModel, and by `trackDelta`
   * Tracks, where a positive number is down. The Items move as a group, as far as the Constraints allow: by default it
   * stops at the first and the last Track. A Preview of a moved Item ends, as with any Transaction on its Items.
   */
  move: { delta?: number; trackDelta?: number };
  /**
   * Moves one edge of each selected Item that has a duration by `delta`, in the unit of the TimeModel, in one
   * Transaction. The other edge stays where it is. Points stay as they are. The Items change as a group, as far as the
   * Constraints allow: by default each one stays at least 1 long. A Preview of a changed Item ends.
   */
  resize: { edge: 'start' | 'end'; delta: number };
  /**
   * Cuts each selected Item that `at` is inside into two at that time, in one Transaction, unless a Constraint rejects
   * it: by default when a part would be shorter than 1. `at` is the current time without it. The left part keeps the id,
   * so the Selection and the Focus stay on it. The right part is a copy with a new id from `createId`. Points and Items
   * that `at` is on the edge of stay whole. A Preview of a cut Item ends.
   */
  split: { at?: number };
  /**
   * Moves the selected Items by one key step, in one Transaction, as far as the Constraints allow: the Item with the
   * Focus, or else the first selected one, starts one step from where it started. With the View of a key the step goes
   * to the next line of its grid or is its fixed step (`View.stepFrom`); without a View it is the fixed step of the
   * TimeModel, or one time unit.
   */
  nudge: { direction: 'earlier' | 'later'; large?: boolean };
  /**
   * Grabs the selected Items with keys: a part of them is shown as a Preview, and the grab mode (`grabMode`) is on
   * while that Preview is shown. `part` is the whole Items without it. A grab of another part commits the change of the part before. When the
   * Item with the Focus is not selected, it is selected first, as a drag selects the Item under the pointer.
   */
  grab: { part?: GrabPart };
  /**
   * Moves the grabbed part by a key step, as `nudge` does, from where it is in the Preview. Up and down move whole
   * Items to another Track. Without a grab it does nothing.
   */
  grabStep: { direction: 'earlier' | 'later' | 'up' | 'down'; large?: boolean };
  /** Commits the grabbed change and ends the grab. Without a grab it does nothing. */
  drop: undefined;
  /** Ends the grab without a change, and says so. Without a grab it does nothing, and a Preview of another Plugin stays. */
  cancelGrab: undefined;
  /** Ends the Preview without a change, of a drag or the app. A key bound to it is left to the page without one. */
  cancel: undefined;
  /** Moves the Focus to an Item. The Selection stays as it is. */
  focus: { id: string };
  /**
   * Moves the Focus to a neighbour of the Item that has it: the Item before or after it in time on its Track,
   * or the Item at the same time, or else the closest one, in the next Track above or below that has Items.
   * Without a Focus it goes to the first Item. The Item is selected, unless `select` is false. With `extend`, the
   * range from the anchor to it is selected, as `selectRange` does.
   */
  focusNext: { direction: 'previous' | 'next' | 'up' | 'down'; select?: boolean; extend?: boolean };
  /** Moves the Clock to a time, in the unit of the TimeModel. */
  seek: { time: number };
  play: undefined;
  pause: undefined;
  togglePlay: undefined;
}

/**
 * The argument of every Command, by name. An app or a Plugin adds its own with declaration merging, and gives its
 * definition in the `commands` of a Plugin:
 *
 * ```ts
 * declare module '@timelined/core' {
 *   interface Commands {
 *     duplicate: { times: number };
 *   }
 * }
 * ```
 */
// Open for declaration merging, while the Commands of the core stay closed.
export interface Commands extends BaselineCommands {}

export interface CommandContext<TItem extends AnyItem = AnyItem> {
  timeline: TimelineInstance<TItem>;
  /** The View that the input came through, such as a key. `null` for a call from code. */
  view: View | null;
}

export interface CommandDef<TArgs, TItem extends AnyItem = AnyItem> {
  /** Returns `false` when it did nothing. The key that ran it is then left to the page. */
  // biome-ignore lint/suspicious/noConfusingVoidType: a Command that always does something has no return
  run(context: CommandContext<TItem>, args: TArgs): boolean | void;
}

export type CommandDefs<TItem extends AnyItem = AnyItem> = {
  [TName in keyof Commands]: CommandDef<Commands[TName], TItem>;
};

/** A Command with its argument, as data. A Binding is one with a key. */
export type CommandCall = {
  [TName in keyof Commands]: Commands[TName] extends undefined
    ? { command: TName; args?: undefined }
    : { command: TName; args: Commands[TName] };
}[keyof Commands];

/** Each Command as a function. It returns whether the Command did something. */
export type CommandFunctions = {
  [TName in keyof Commands]: Commands[TName] extends undefined ? () => boolean : (args: Commands[TName]) => boolean;
};
