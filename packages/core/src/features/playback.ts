import type { Binding } from '../bindings';
import { checkFinite } from '../check';
import type { Plugin } from '../plugins';
import type { PointerHandler } from '../pointer';
import type { AnyItem } from '../records';

/** The Commands of the playback Plugin. */
export interface PlaybackCommands {
  /** Moves the Clock to a time, in the unit of the TimeModel. */
  seek: { time: number };
  /** Starts the Clock. */
  play: undefined;
  /** Stops the Clock where it is. */
  pause: undefined;
  /** Pauses the Clock while it plays, and else plays it. */
  togglePlay: undefined;
}

/** Space plays or pauses. */
const playbackBindings: readonly Binding<PlaybackCommands>[] = [{ key: 'Space', command: 'togglePlay' }];

/** A click on the Ruler moves the Clock there, and a drag on it moves the Clock with the pointer. */
const rulerPointer: PointerHandler<AnyItem, PlaybackCommands> = {
  click({ target, time }, { timeline, view }) {
    if (target.kind !== 'ruler') {
      return false;
    }
    timeline.run({ command: 'seek', args: { time } }, view);
    return true;
  },
  drag({ target, time }, { timeline, view }) {
    if (target.kind !== 'ruler' || !timeline.run({ command: 'seek', args: { time } }, view)) {
      return null;
    }
    return {
      move: at => {
        timeline.run({ command: 'seek', args: { time: at.time } }, view);
      },
      end: () => undefined,
      cancel: () => undefined,
    };
  },
};

/** Playing, pausing and seeking the Clock, with the key for it and by click or drag on the Ruler. */
export function playbackPlugin(): Plugin<AnyItem, PlaybackCommands> {
  return {
    name: 'playback',
    commands: {
      seek: {
        run({ timeline }, { time }) {
          checkFinite('The time of a seek', time);
          timeline.clock.seek(timeline.timeModel.toSeconds(time));
        },
      },
      play: { run: ({ timeline }) => timeline.clock.play() },
      pause: { run: ({ timeline }) => timeline.clock.pause() },
      togglePlay: {
        run: ({ timeline }) => (timeline.clock.playing ? timeline.clock.pause() : timeline.clock.play()),
      },
    },
    bindings: playbackBindings,
    pointerHandlers: [rulerPointer],
  };
}
