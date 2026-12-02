import type { AnyItem, CommandsOf, TimelineOptions } from '@timelined/core';
import type { EditorPreset } from '@timelined/presets';

/** The options of a Timeline whose Plugins are those of `editorPreset`, with some slots changed or left out. */
export type PresetOptions = Omit<TimelineOptions<AnyItem, CommandsOf<EditorPreset>>, 'plugins'> & {
  plugins?: EditorPreset;
};
