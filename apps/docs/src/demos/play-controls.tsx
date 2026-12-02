import { type AnyItem, Timeline, type TimelineInstance, usePlaying, useTimeline } from '@timelined/react';
import type { PlaybackCommands } from '@timelined/react/presets';

/** Play and pause, with the time beside it, for a Timeline with the playback Plugin. */
export function PlayControls() {
  const timeline = useTimeline<TimelineInstance<AnyItem, PlaybackCommands>>();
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
