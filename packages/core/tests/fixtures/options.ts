import type { AnyItem, CommandsOf, EditorPreset, TimelineOptions } from '@timelined/core';

/** The options of a Timeline whose Plugins are those of `editorPreset`, with some slots changed or left out. */
export type PresetOptions = Omit<TimelineOptions<AnyItem, CommandsOf<EditorPreset>>, 'plugins'> & {
  plugins?: EditorPreset;
};
