import { type AnyItem, type Binding, batch, type Plugin } from '@timelined/core';
import { type FocusDirection, neighbourOf } from './neighbour';
import type { SelectionCommands } from './selection';
import { arrows } from './shared';

/** The Commands of the focus Plugin. */
export interface FocusCommands {
  /** Moves the Focus to an Item. The Selection stays as it is. */
  focus: { id: string };
  /**
   * Moves the Focus to a neighbour of the Item that has it: the Item before or after it in time on its Track,
   * or the Item at the same time, or else the closest one, in the next Track above or below that has Items.
   * Without a Focus it goes to the first Item. The Item is selected, unless `select` is false. With `extend`, the
   * range from the anchor to it is selected, as `selectRange` does, whatever `select` says. Each selects only when a
   * Plugin brings its Command, `select` or `selectRange`, as the selection Plugin does.
   */
  focusNext: { direction: FocusDirection; select?: boolean; extend?: boolean };
}

/** The Commands of the selection Plugin that the focus Plugin runs, when it is there. */
type FocusUses = Pick<SelectionCommands, 'select' | 'selectRange'>;

/**
 * An arrow key moves the Focus and selects the Item there. With Mod it moves the Focus alone, with Shift it extends the
 * Selection from the anchor to it.
 */
const focusBindings = Object.entries(arrows).flatMap(([key, direction]): Binding<FocusCommands>[] => [
  { key, command: 'focusNext', args: { direction }, repeat: true },
  { key: `Mod+${key}`, command: 'focusNext', args: { direction, select: false }, repeat: true },
  { key: `Shift+${key}`, command: 'focusNext', args: { direction, extend: true }, repeat: true },
]);

/** Moving the Focus between Items, with the keys for it. */
export function focusPlugin(): Plugin<AnyItem, FocusCommands, FocusUses> {
  return {
    name: 'focus',
    commands: {
      focus: {
        run({ timeline }, { id }) {
          timeline.setFocus(id);
        },
      },
      focusNext: {
        run({ timeline, view }, { direction, select = true, extend = false }) {
          const focused = timeline.state.focus.get();
          const next = neighbourOf(
            timeline.state.visibleTracks.get(),
            trackId => timeline.queryRange(trackId, -Number.MAX_VALUE, Number.MAX_VALUE),
            focused ? timeline.getItem(focused.id) : undefined,
            direction,
          );
          // At the end of a Track the Focus stays, and the key goes to the page.
          if (!next || next.id === focused?.id) {
            return false;
          }
          batch(() => {
            timeline.setFocus(next.id);
            // Through the Commands, so a Plugin of the app that replaces the selection Plugin decides. They get the View
            // of the key, which such a Command may need.
            if (extend && 'selectRange' in timeline.commands) {
              timeline.run({ command: 'selectRange', args: { to: next.id } }, view);
            } else if (select && !extend && 'select' in timeline.commands) {
              timeline.run({ command: 'select', args: { ids: [next.id] } }, view);
            }
          });
          return true;
        },
      },
    },
    bindings: focusBindings,
  };
}
