import type { ViewInput } from './input';
import type { TimelineInstance } from './timeline';

/** One window onto a Timeline. */
export interface View {
  readonly timeline: TimelineInstance;
  /** The entry for neutral input events. */
  input(event: ViewInput): void;
}

export function createView(timeline: TimelineInstance): View {
  return {
    timeline,
    input({ target }) {
      if (target.kind === 'item') {
        timeline.commands.select({ ids: [target.id] });
      } else {
        timeline.commands.clearSelection();
      }
    },
  };
}
