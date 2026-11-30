import type { Plugin } from '../plugins';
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
  selection?: false | Plugin | undefined;
  focus?: false | Plugin | undefined;
  editing?: false | Plugin | undefined;
  grab?: false | Plugin | undefined;
  playback?: false | Plugin | undefined;
  snapping?: false | Plugin | undefined;
}

/**
 * The Plugins of an editable Timeline, in this order: selection, focus, editing, grab, playback and snapping. They keep
 * their state per Timeline, so one list serves several Timelines. Each call makes new Plugin objects, which a Timeline
 * sets up again, so call it once, outside of a render. An app adds its own Plugins after it:
 * `plugins: [...editorPreset({ grab: false }), history()]`.
 */
export function editorPreset(options: EditorPresetOptions = {}): Plugin[] {
  const slots: [keyof EditorPresetOptions, () => Plugin][] = [
    ['selection', selectionPlugin],
    ['focus', focusPlugin],
    ['editing', editingPlugin],
    ['grab', grabPlugin],
    ['playback', playbackPlugin],
    ['snapping', snappingPlugin],
  ];
  return slots.flatMap(([slot, make]) => {
    const given = options[slot];
    return given === false ? [] : [given ?? make()];
  });
}
