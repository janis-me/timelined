import type { AnyItem } from './records';
import type { TimelineInstance } from './timeline';
import type { View } from './view';

/**
 * Commands of any name with any argument: what code runs that does not know the Commands, such as the Bindings of a
 * config. A Plugin names its own Commands with an interface instead, such as `SelectionCommands`. Code that types
 * with it gets no check of names or arguments.
 */
export type AnyCommands = Record<string, unknown>;

/**
 * No Commands: those of a Timeline without Plugins, or of a Plugin that brings or uses none. It is the default of every
 * `TCommands` and `TUses` parameter.
 */
export type NoCommands = Record<never, never>;

/** The argument of a Command of `TCommands`, also of one that it may not have. */
type ArgumentOf<TCommands extends object, TName extends keyof TCommands> = Required<TCommands>[TName];

/**
 * A Command with its argument, as data, typed by the Commands that it may name: an interface of the argument of each
 * Command by name, where `undefined` means the Command takes none. A Binding is one with a key, and `timeline.run`
 * takes one: `{ command: 'select', args: { ids: ['a'] } }`. With `AnyCommands` any name and argument fit.
 */
export type CommandCall<TCommands extends object = AnyCommands> = string extends keyof TCommands
  ? { command: string; args?: unknown }
  : {
      [TName in keyof TCommands & string]-?: ArgumentOf<TCommands, TName> extends undefined
        ? { command: TName; args?: undefined }
        : { command: TName; args: ArgumentOf<TCommands, TName> };
    }[keyof TCommands & string];

/**
 * Each Command as a function, which returns whether the Command did something: the type of `timeline.commands`. A
 * Command that takes no argument is called without one. One that may be missing, as a Command that a Plugin uses, is
 * optional, so check it first: `'select' in timeline.commands`.
 */
export type CommandFunctions<TCommands extends object = NoCommands> = string extends keyof TCommands
  ? Readonly<Record<string, (args?: unknown) => boolean>>
  : {
      readonly [TName in keyof TCommands]: ArgumentOf<TCommands, TName> extends undefined
        ? () => boolean
        : (args: ArgumentOf<TCommands, TName>) => boolean;
    };

/** What a Command gets besides its argument. `TCommands` are the Commands that it may run through the Timeline. */
export interface CommandContext<TItem extends AnyItem = AnyItem, TCommands extends object = NoCommands> {
  /** The Timeline that runs the Command. */
  timeline: TimelineInstance<TItem, TCommands>;
  /** The View that the input came through, such as a key. `null` for a call from code. */
  view: View | null;
}

/**
 * The definition of a Command: what a Plugin brings for each Command in `commands`. `TArgs` is its argument,
 * `undefined` for one that takes none, and `TCommands` are the Commands that it may run through the Timeline.
 */
export interface CommandDef<TArgs, TItem extends AnyItem = AnyItem, TCommands extends object = NoCommands> {
  /**
   * Does what the Command does. Returns `false` when it did nothing, and a key bound to it then goes to the page.
   * Returning nothing counts as `true`.
   */
  // biome-ignore lint/suspicious/noConfusingVoidType: a Command that always does something has no return
  run(context: CommandContext<TItem, TCommands>, args: TArgs): boolean | void;
}

/**
 * The definition of each Command of `TCommands`, which may run `TSees` through the Timeline: the type of the `commands`
 * of a Plugin. Each Command of the interface needs one.
 */
export type CommandDefs<TCommands extends object, TItem extends AnyItem = AnyItem, TSees extends object = TCommands> = {
  [TName in keyof TCommands]-?: CommandDef<ArgumentOf<TCommands, TName>, TItem, TSees>;
};
