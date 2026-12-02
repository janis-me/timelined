import type { AnyPlugin } from '@timelined/core';
import { editingPlugin } from './editing';
import { focusPlugin } from './focus';
import { grabPlugin } from './grab';
import { playbackPlugin } from './playback';
import { selectionPlugin } from './selection';
import { snappingPlugin } from './snapping';

/**
 * A slot of `editorPreset` for each of its Plugins: `false` leaves it out, and a Plugin takes its place in the list,
 * such as `selectionPlugin({ range })` or a Plugin of the app. Without it, the Plugin of the library.
 */
export interface EditorPresetOptions {
  /** In place of `selectionPlugin()`. */
  selection?: false | AnyPlugin | undefined;
  /** In place of `focusPlugin()`. */
  focus?: false | AnyPlugin | undefined;
  /** In place of `editingPlugin()`. */
  editing?: false | AnyPlugin | undefined;
  /** In place of `grabPlugin()`. */
  grab?: false | AnyPlugin | undefined;
  /** In place of `playbackPlugin()`. */
  playback?: false | AnyPlugin | undefined;
  /** In place of `snappingPlugin()`. */
  snapping?: false | AnyPlugin | undefined;
}

/** The Plugins of `editorPreset` without options, by slot. */
interface EditorPresetDefaults {
  selection: ReturnType<typeof selectionPlugin>;
  focus: ReturnType<typeof focusPlugin>;
  editing: ReturnType<typeof editingPlugin>;
  grab: ReturnType<typeof grabPlugin>;
  playback: ReturnType<typeof playbackPlugin>;
  snapping: ReturnType<typeof snappingPlugin>;
}

/**
 * The Plugin of a slot: the given one, or else the one of the library, and none for a slot that is `false` or may be
 * one of two, whose Commands may then be missing.
 */
type SlotPlugin<TOptions, TSlot extends keyof EditorPresetDefaults> = TSlot extends keyof TOptions
  ? [TOptions[TSlot]] extends [undefined]
    ? EditorPresetDefaults[TSlot]
    : [TOptions[TSlot]] extends [AnyPlugin]
      ? TOptions[TSlot]
      : never
  : EditorPresetDefaults[TSlot];

/**
 * The Plugins that `editorPreset` gives for these options, typed so that the Commands of the Timeline follow them.
 * `EditorPreset` alone is the list with every slot as the library has it. `ReturnType<typeof editorPreset>` is not: it
 * is the list for any options, in which every slot may be left out, so it has no Commands.
 */
export type EditorPreset<TOptions extends EditorPresetOptions = Record<never, never>> = readonly {
  [TSlot in keyof EditorPresetDefaults]: SlotPlugin<TOptions, TSlot>;
}[keyof EditorPresetDefaults][];

/**
 * The Plugins of an editable Timeline, in this order: selection, focus, editing, grab, playback and snapping. They keep
 * their state per Timeline, so one list serves several Timelines. Each call makes new Plugin objects, which a Timeline
 * sets up again, so call it once, outside of a render. An app adds its own Plugins after it:
 * `plugins: [...editorPreset({ grab: false }), historyPlugin()]`.
 */
export function editorPreset<const TOptions extends EditorPresetOptions = Record<never, never>>(
  options?: TOptions,
): EditorPreset<TOptions> {
  const given: EditorPresetOptions = options ?? {};
  const slots: [keyof EditorPresetOptions, () => AnyPlugin][] = [
    ['selection', selectionPlugin],
    ['focus', focusPlugin],
    ['editing', editingPlugin],
    ['grab', grabPlugin],
    ['playback', playbackPlugin],
    ['snapping', snappingPlugin],
  ];
  const plugins = slots.flatMap(([slot, make]) => {
    const plugin = given[slot];
    return plugin === false ? [] : [plugin ?? make()];
  });
  // The cast: the list holds, slot by slot, the Plugin that the type of the options names.
  return plugins as unknown as EditorPreset<TOptions>;
}
