import { playbackBindings } from '../bindings';
import { checkFinite } from '../check';
import type { Plugin } from '../plugins';

/** Playing, pausing and seeking the Clock, with the keys for it. */
export function playbackPlugin(): Plugin {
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
  };
}
