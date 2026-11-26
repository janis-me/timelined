import { focusBindings } from '../bindings';
import { neighbourOf } from '../focus';
import type { Plugin } from '../plugins';
import { batch } from '../reactive';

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
        run({ timeline }, { direction, select = true, extend = false }) {
          const focused = timeline.state.focus.get();
          const next = neighbourOf(
            timeline.state.visibleTracks.get(),
            trackId => timeline.queryRange(trackId, -Number.MAX_VALUE, Number.MAX_VALUE),
            focused ? timeline.getItem(focused.id) : undefined,
            direction,
          );
          if (next) {
            batch(() => {
              timeline.setFocus(next.id);
              // The Selection changes only with the selection Plugin, which has these Commands.
              if (extend && 'selectRange' in timeline.commands) {
                timeline.commands.selectRange({ to: next.id });
              } else if (select && !extend && 'select' in timeline.commands) {
                timeline.commands.select({ ids: [next.id] });
              }
            });
          }
        },
      },
    },
    bindings: focusBindings,
  };
}
