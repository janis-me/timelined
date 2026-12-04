import type { Binding, Item, Plugin, PointerHandler } from '@timelined/core';
import { checkAtMost, checkFinite, checkLimit } from './check';

/** The Commands of the playback Plugin. */
export interface PlaybackCommands {
  /** Moves the Clock to a time, in the unit of the TimeModel, held in the bounds of the Plugin. */
  seek: { time: number };
  /** Starts the Clock. */
  play: undefined;
  /** Stops the Clock where it is. */
  pause: undefined;
  /** Pauses the Clock while it plays, and else plays it. */
  togglePlay: undefined;
}

/** The options of `playbackPlugin`. */
export interface PlaybackOptions {
  /**
   * The times that the `seek` Command keeps the Clock in, in the unit of the TimeModel, as for a drag on the Ruler past
   * its edge. `start` is 0 without it, so the Playhead does not go before time 0, and -Infinity lets it. There is no
   * `end` without it. A seek of the Clock itself is not held.
   */
  bounds?: { start?: number | undefined; end?: number | undefined } | undefined;
  /**
   * Whether a press in a View pauses the Clock while it plays: a click, on the Ruler too, and the start of a drag, of an
   * Item or on the Ruler. True without it. With false, a click on the Ruler moves the Clock and it plays on from there.
   */
  pauseOnPress?: boolean | undefined;
}

/** Space plays or pauses. */
const playbackBindings: readonly Binding<PlaybackCommands>[] = [{ key: 'Space', command: 'togglePlay' }];

/** A click on the Ruler moves the Clock there, and a drag on it moves the Clock with the pointer. */
const rulerPointer: PointerHandler<Item, PlaybackCommands> = {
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

/** Pauses the Clock at every press, whichever Plugin takes it. */
const pauseOnPressPointer: PointerHandler<Item, PlaybackCommands> = {
  press(_event, { timeline }) {
    timeline.clock.pause();
  },
};

/** Playing, pausing and seeking the Clock, with the key for it and by click or drag on the Ruler. */
export function playbackPlugin({ bounds, pauseOnPress = true }: PlaybackOptions = {}): Plugin<Item, PlaybackCommands> {
  // An infinity of either sign is no bound on its side.
  const startOption = bounds?.start ?? 0;
  const endOption = bounds?.end ?? Number.POSITIVE_INFINITY;
  const start = startOption === Number.POSITIVE_INFINITY ? Number.NEGATIVE_INFINITY : startOption;
  const end = endOption === Number.NEGATIVE_INFINITY ? Number.POSITIVE_INFINITY : endOption;
  checkLimit('The start of the bounds of playbackPlugin', start);
  checkLimit('The end of the bounds of playbackPlugin', end);
  checkAtMost('The start of the bounds of playbackPlugin', start, 'its end', end);
  return {
    name: 'playback',
    commands: {
      seek: {
        run({ timeline }, { time }) {
          checkFinite('The time of a seek', time);
          timeline.clock.seek(timeline.timeModel.toSeconds(Math.min(Math.max(time, start), end)));
        },
      },
      play: { run: ({ timeline }) => timeline.clock.play() },
      pause: { run: ({ timeline }) => timeline.clock.pause() },
      togglePlay: {
        run: ({ timeline }) => (timeline.clock.playing ? timeline.clock.pause() : timeline.clock.play()),
      },
    },
    bindings: playbackBindings,
    pointerHandlers: pauseOnPress ? [pauseOnPressPointer, rulerPointer] : [rulerPointer],
  };
}
