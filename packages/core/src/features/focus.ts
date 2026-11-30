import type { Binding } from '../bindings';
import { neighbourOf } from '../focus';
import type { Plugin } from '../plugins';
import { batch } from '../reactive';
import { arrows } from './shared';

/** An arrow key moves the Focus and selects the Item there. With Mod it moves the Focus alone. */
const focusBindings: readonly Binding[] = Object.entries(arrows).flatMap(([key, direction]): Binding[] => [
  { key, command: 'focusNext', args: { direction }, repeat: true },
  { key: `Mod+${key}`, command: 'focusNext', args: { direction, select: false }, repeat: true },
]);

/** Moving the Focus between Items, with the keys for it. */
export function focusPlugin(): Plugin {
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
            // The Selection changes only with the selection Plugin, which has these Commands. With the View of the
            // key, which a Command of the app may need.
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
