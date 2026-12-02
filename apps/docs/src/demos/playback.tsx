import { Timeline } from '@timelined/react';
import { playbackPlugin } from '@timelined/react/presets';
import { items, tracks } from './data';
import { DemoTimeline } from './demo-timeline';
import { PlayControls } from './play-controls';

// #region plugins
const plugins = [playbackPlugin()];
// #endregion plugins

/** Play, pause, and seek on the Ruler. Nothing else: no selection, no edits. */
export function PlaybackDemo() {
  return (
    <div className="demo not-prose">
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
        <PlayControls />
        <DemoTimeline playhead />
      </Timeline.Provider>
    </div>
  );
}
