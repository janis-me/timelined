import { type Item, Timeline, type TimelineInstance, usePlaying, useTimeline } from '@timelined/react';
import type { PlaybackCommands } from '@timelined/react/plugins';

/** Play and pause, with the time beside it, for a Timeline with the playback Plugin. */
export function PlayControls() {
  const timeline = useTimeline<TimelineInstance<Item, PlaybackCommands>>();
  const playing = usePlaying();
  return (
    <div className="demo-toolbar">
      <button type="button" onClick={() => timeline.commands.togglePlay()}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <Timeline.Time />
    </div>
  );
}
