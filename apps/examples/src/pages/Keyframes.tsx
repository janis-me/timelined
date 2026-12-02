import {
  type AnyItem,
  type AnyTrack,
  type CommandsOf,
  frames,
  Timeline,
  type TimelineInstance,
  useCreateTimeline,
  useItems,
  usePlaying,
  useTime,
  useTimeline,
} from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import type { ReactNode } from 'react';
import { TryThis } from '../TryThis';

// Made once, outside of a render: new Plugin objects would set up again and start over.
const plugins = editorPreset();

/** The Timeline of the page, with the Commands of its Plugins, for the components below its Provider. */
type KeyframesTimeline = TimelineInstance<AnyItem, CommandsOf<typeof plugins>>;

const FPS = 30;

/** A property of the animated layer, one per Track. */
const properties: Record<string, { name: string; unit: string }> = {
  x: { name: 'Position X', unit: 'px' },
  y: { name: 'Position Y', unit: 'px' },
  scale: { name: 'Scale', unit: '%' },
  opacity: { name: 'Opacity', unit: '%' },
};

const tracks: AnyTrack[] = Object.keys(properties).map(id => ({ id }));

/** A keyframe is a Point: the property has `value` at its frame, and moves in a straight line to the next one. */
interface Keyframe extends AnyItem {
  value: number;
}

const keyframe = (trackId: string, start: number, value: number, id: string = crypto.randomUUID()): Keyframe => ({
  id,
  trackId,
  start,
  value,
  label: `${properties[trackId]?.name} ${value}`,
});

// Frames.
const keyframes: Keyframe[] = [
  keyframe('x', 0, 0, 'x-0'),
  keyframe('x', 45, 320, 'x-45'),
  keyframe('x', 120, 320, 'x-120'),
  keyframe('x', 150, 0, 'x-150'),
  keyframe('y', 0, 0, 'y-0'),
  keyframe('y', 60, 180, 'y-60'),
  keyframe('y', 150, 0, 'y-150'),
  keyframe('scale', 30, 100, 'scale-30'),
  keyframe('scale', 75, 150, 'scale-75'),
  keyframe('scale', 105, 100, 'scale-105'),
  keyframe('opacity', 0, 0, 'opacity-0'),
  keyframe('opacity', 15, 100, 'opacity-15'),
  keyframe('opacity', 135, 100, 'opacity-135'),
  keyframe('opacity', 150, 0, 'opacity-150'),
];

/** A keyframe belongs to its property. */
const itemOptions = { trackChangeable: false };

function isKeyframe(item: AnyItem): item is Keyframe {
  return 'value' in item;
}

/** The value of a property at a time: between two keyframes on a straight line, before the first and after the last flat. */
function valueAt(timeline: TimelineInstance, trackId: string, time: number): number | undefined {
  const keys = timeline.queryRange(trackId, -Number.MAX_VALUE, Number.MAX_VALUE).filter(isKeyframe);
  const after = keys.findIndex(item => item.start > time);
  const next = after === -1 ? undefined : keys[after];
  const previous = after === -1 ? keys.at(-1) : keys[after - 1];
  if (!(previous && next)) {
    return (previous ?? next)?.value;
  }
  return previous.value + ((next.value - previous.value) * (time - previous.start)) / (next.start - previous.start);
}

/** A diamond on its frame, named by the label of the Item for screen readers. */
function KeyframeItem({ item }: { item: AnyItem }): ReactNode {
  return <Timeline.Item className="keyframe" aria-label={item.label} />;
}

const itemComponents = { default: KeyframeItem };

/** The name of the property, its value at the playhead, and a button that adds a keyframe there with that value. */
function PropertyHeader({ trackId }: { trackId: string }): ReactNode {
  const timeline = useTimeline<KeyframesTimeline>();
  const time = useTime();
  // Read for the render: the value changes when a keyframe moves, too.
  useItems();
  const property = properties[trackId];
  const value = valueAt(timeline, trackId, time);

  const addKey = (): void => {
    // The frame that is showing: the Clock is between two frames while it plays.
    const start = Math.round(timeline.now());
    const existing = timeline.queryRange(trackId, start, start).find(item => item.start === start);
    // The value at that frame, not the one of the last render, which is up to 100 ms old while playing.
    const added = existing ?? keyframe(trackId, start, Math.round(valueAt(timeline, trackId, start) ?? 0));
    if (!existing) {
      timeline.transact(tx => tx.addItem(added));
    }
    timeline.commands.select({ ids: [added.id] });
  };

  return (
    <>
      <span className="property-name">{property?.name}</span>
      <span className="property-value">
        {value === undefined ? '-' : Math.round(value)}
        {property?.unit}
      </span>
      <button type="button" onClick={addKey} aria-label={`Add a keyframe of ${property?.name} at the playhead`}>
        +
      </button>
    </>
  );
}

function Transport(): ReactNode {
  const timeline = useTimeline<KeyframesTimeline>();
  const playing = usePlaying();
  return (
    <div className="toolbar">
      <button type="button" onClick={() => timeline.commands.togglePlay()}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <button type="button" onClick={() => timeline.commands.seek({ time: 0 })}>
        To start
      </button>
      <Timeline.Time />
    </div>
  );
}

/** Five seconds of animation at 30 frames per second, with one Track per property of a layer. */
export function Keyframes(): ReactNode {
  const timeline = useCreateTimeline({
    timeModel: frames({ fps: FPS }),
    defaultItems: keyframes,
    defaultTracks: tracks,
    itemOptions,
    plugins,
  });
  return (
    <main>
      <h1>Keyframes</h1>
      <p>One Track per property. The headers show the values at the playhead.</p>
      <TryThis
        steps={[
          'Play, or drag the Ruler, and watch the values.',
          'Drag a keyframe, or Shift-click to select several.',
          'Press + in a header to add a keyframe at the playhead.',
        ]}
      />
      <Timeline.Provider timeline={timeline}>
        <Transport />
        <Timeline.Root
          className="timeline keyframes"
          defaultViewport={{ zoom: 5 }}
          minZoom={1}
          maxZoom={40}
          itemComponents={itemComponents}
        >
          <Timeline.Ruler />
          <Timeline.Tracks>
            {({ track }) => (
              <Timeline.Track>
                <Timeline.TrackHeader>{track ? <PropertyHeader trackId={track.id} /> : null}</Timeline.TrackHeader>
                <Timeline.TrackLane />
              </Timeline.Track>
            )}
          </Timeline.Tracks>
          <Timeline.SnapGuide />
          <Timeline.Playhead />
        </Timeline.Root>
      </Timeline.Provider>
    </main>
  );
}
