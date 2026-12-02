import { type AnyItem, Timeline } from '@timelined/react';
import { trackNames } from './data';

/** An Item with a handle at each edge, which a drag resizes from. */
function Clip({ item }: { item: AnyItem }) {
  return (
    <Timeline.Item>
      <Timeline.ResizeHandle edge="start" />
      {item.label}
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

const itemComponents = { default: Clip };

/**
 * The Timeline of the demos: a Ruler and the Tracks with a name each. The Playhead only where a Plugin uses it; base.css
 * hides the resize handles without the editing Plugin. The View options that a demo has a control for are passed on.
 */
export function DemoTimeline({
  playhead = false,
  snapPx,
  step,
}: {
  playhead?: boolean;
  snapPx?: number;
  step?: number;
}) {
  return (
    <Timeline.Root className="timeline" itemComponents={itemComponents} snapPx={snapPx} step={step}>
      <Timeline.Ruler />
      <Timeline.Tracks>
        {({ track }) => (
          <Timeline.Track>
            {track ? <Timeline.TrackHeader>{trackNames[track.id]}</Timeline.TrackHeader> : null}
            <Timeline.TrackLane />
          </Timeline.Track>
        )}
      </Timeline.Tracks>
      {playhead ? <Timeline.Playhead /> : null}
    </Timeline.Root>
  );
}
