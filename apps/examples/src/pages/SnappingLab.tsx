import {
  type Item,
  Timeline,
  type TimelineInstance,
  type Track,
  useCreateTimeline,
  useCreateView,
  useValue,
} from '@timelined/react';
import { gridSnap, itemsSnap, playheadSnap, type SnapSource, snappingPlugin } from '@timelined/react/plugins';
import { editorPreset } from '@timelined/react/presets';
import { type ReactNode, useMemo, useState } from 'react';
import { TryThis } from '../TryThis';

// Made once, outside of a render: new Plugin objects would set up again and start over. Only the snapping Plugin is
// made again, for each snap distance.
const others = editorPreset({ snapping: false });

const tracks: Track[] = [{ id: 'markers' }, { id: 'a' }, { id: 'b' }];

const trackNames: Record<string, string> = { markers: 'Markers', a: 'Clips A', b: 'Clips B' };

// Milliseconds.
const items: Item[] = [
  { id: 'm1', trackId: 'markers', start: 2350, label: 'Beat', type: 'marker' },
  { id: 'm2', trackId: 'markers', start: 5120, label: 'Drop', type: 'marker' },
  { id: 'a1', trackId: 'a', start: 500, duration: 1700, label: 'A1' },
  { id: 'a2', trackId: 'a', start: 3000, duration: 1500, label: 'A2' },
  { id: 'b1', trackId: 'b', start: 1200, duration: 2400, label: 'B1' },
  { id: 'b2', trackId: 'b', start: 4800, duration: 1600, label: 'B2' },
];

function Clip({ item }: { item: Item }): ReactNode {
  return (
    <Timeline.Item>
      <Timeline.ResizeHandle edge="start" />
      {item.label}
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

function Marker({ item }: { item: Item }): ReactNode {
  return <Timeline.Item className="marker">{item.label}</Timeline.Item>;
}

const itemComponents = { default: Clip, marker: Marker };

/** The markers of the page as their own source. With a priority above 0 they win over a closer clip edge. */
function markersSnap(priority: number): SnapSource {
  return {
    key: 'markers',
    priority,
    // Without the markers that move, so that a marker does not snap back to where it was.
    candidates: ({ timeline, items: dragged }) => {
      const moving = new Set(dragged.map(item => item.id));
      return timeline
        .queryRange('markers', -Number.MAX_VALUE, Number.MAX_VALUE)
        .filter(item => item.type === 'marker' && !moving.has(item.id))
        .map(item => item.start);
    },
  };
}

interface Sources {
  items: boolean;
  playhead: boolean;
  grid: boolean;
  markersFirst: boolean;
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}): ReactNode {
  return (
    <label>
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

/** What the drag in progress snapped to: the source and the time. */
function SnapReadout({ timeline }: { timeline: TimelineInstance }): ReactNode {
  const snap = useValue(timeline.state.preview)?.snap;
  // Not a live region: it changes with every move of the pointer.
  return (
    <output className="snap-readout" aria-live="off">
      {snap ? `Snapped to ${snap.source} at ${Math.round(snap.time)} ms` : 'Not snapped'}
    </output>
  );
}

/** Each source of snapping can be turned on and off, and the markers can take priority over the other sources. */
export function SnappingLab(): ReactNode {
  const [sources, setSources] = useState<Sources>({
    items: true,
    playhead: true,
    grid: true,
    markersFirst: true,
  });
  const [snapPx, setSnapPx] = useState(8);
  const set = (source: keyof Sources) => (checked: boolean) =>
    setSources(current => ({ ...current, [source]: checked }));

  const snapSources = useMemo(
    () => [
      // Clip edges cover the markers too: this source only lifts them above the others.
      ...(sources.markersFirst ? [markersSnap(1)] : []),
      ...(sources.items ? [itemsSnap()] : []),
      ...(sources.playhead ? [playheadSnap()] : []),
      ...(sources.grid ? [gridSnap()] : []),
    ],
    [sources],
  );
  const plugins = useMemo(() => [...others, snappingPlugin({ px: snapPx })], [snapPx]);
  const timeline = useCreateTimeline({ defaultItems: items, defaultTracks: tracks, lists: { snapSources }, plugins });
  const view = useCreateView(timeline, { defaultViewport: { zoom: 0.12 } });

  return (
    <main>
      <h1>Snapping lab</h1>
      <p>Turn snap sources on and off, and change how close a drag snaps.</p>
      <TryThis
        steps={[
          'Drag a clip near a marker and a clip edge at once.',
          'Turn off "Markers first" and try again.',
          'Change the snap distance.',
        ]}
      />
      <Timeline.Provider timeline={timeline}>
        <div className="toolbar">
          <Toggle label="Clip edges" checked={sources.items} onChange={set('items')} />
          <Toggle label="Playhead" checked={sources.playhead} onChange={set('playhead')} />
          <Toggle label="Grid" checked={sources.grid} onChange={set('grid')} />
          <Toggle label="Markers first" checked={sources.markersFirst} onChange={set('markersFirst')} />
          <label>
            Snap distance {snapPx} px
            <input
              type="range"
              min={0}
              max={30}
              value={snapPx}
              onChange={event => setSnapPx(Number(event.target.value))}
            />
          </label>
          <SnapReadout timeline={timeline} />
        </div>
        <Timeline.Root className="timeline lab" view={view} itemComponents={itemComponents}>
          <Timeline.Ruler />
          <Timeline.Tracks>
            {({ track }) => (
              <Timeline.Track>
                <Timeline.TrackHeader>{track ? trackNames[track.id] : null}</Timeline.TrackHeader>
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
