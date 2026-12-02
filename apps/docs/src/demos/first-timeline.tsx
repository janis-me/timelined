import { type Item, Timeline, type Track } from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';

// Made once, outside of a render: new Plugin objects would set up again.
const plugins = editorPreset();

const tracks: Track[] = [{ id: 'video' }, { id: 'audio' }];

const items: Item[] = [
  { id: 'intro', trackId: 'video', start: 0, duration: 1500, label: 'Intro' },
  { id: 'voice', trackId: 'audio', start: 500, duration: 3000, label: 'Voice' },
];

// An Item with a handle at each edge, to resize it with a drag.
function Clip({ item }: { item: Item }) {
  return (
    <Timeline.Item>
      <Timeline.ResizeHandle edge="start" />
      {item.label}
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

const itemComponents = { default: Clip };

export function FirstTimeline() {
  return (
    <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
      <Timeline.Root className="timeline" itemComponents={itemComponents}>
        <Timeline.Ruler />
        <Timeline.Tracks>
          {() => (
            <Timeline.Track>
              <Timeline.TrackLane />
            </Timeline.Track>
          )}
        </Timeline.Tracks>
        <Timeline.Playhead />
      </Timeline.Root>
    </Timeline.Provider>
  );
}
