import {
  type AnyItem,
  type AnyTrack,
  gridSnap,
  itemsSnap,
  playheadSnap,
  type SnapSource,
  Timeline,
  useCreateTimeline,
  useCreateView,
  useValue,
  type View,
} from '@timelined/react';
import { type ReactNode, useMemo, useState } from 'react';
import { TryThis } from '../TryThis';

const tracks: AnyTrack[] = [{ id: 'markers' }, { id: 'a' }, { id: 'b' }];

const trackNames: Record<string, string> = { markers: 'Markers', a: 'Clips A', b: 'Clips B' };

// Milliseconds.
const items: AnyItem[] = [
  { id: 'm1', trackId: 'markers', start: 2350, label: 'Beat', type: 'marker' },
  { id: 'm2', trackId: 'markers', start: 5120, label: 'Drop', type: 'marker' },
  { id: 'a1', trackId: 'a', start: 500, duration: 1700, label: 'A1' },
  { id: 'a2', trackId: 'a', start: 3000, duration: 1500, label: 'A2' },
  { id: 'b1', trackId: 'b', start: 1200, duration: 2400, label: 'B1' },
  { id: 'b2', trackId: 'b', start: 4800, duration: 1600, label: 'B2' },
];

function Clip({ item }: { item: AnyItem }): ReactNode {
  return (
    <Timeline.Item>
      <Timeline.ResizeHandle edge="start" />
      {item.label}
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

function Marker({ item }: { item: AnyItem }): ReactNode {
  return <Timeline.Item className="marker">{item.label}</Timeline.Item>;
}

const itemComponents = { default: Clip, marker: Marker };

/** The markers of the page as their own source. With a priority above 0 they win over a closer clip edge. */
function markersSnap(priority: number): SnapSource {
  return {
    key: 'markers',
    priority,
    candidates: ({ timeline }) =>
      timeline
        .queryRange('markers', -Number.MAX_VALUE, Number.MAX_VALUE)
        .filter(item => item.type === 'marker')
        .map(item => item.start),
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
function SnapReadout({ view }: { view: View }): ReactNode {
  const snap = useValue(view.state.snap);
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
  const timeline = useCreateTimeline({ defaultItems: items, defaultTracks: tracks, snapSources });
  const view = useCreateView(timeline, { defaultViewport: { zoom: 0.12 }, snapPx });

  return (
    <main>
      <h1>Snapping lab</h1>
      <p>
        A drag snaps an edge to the closest time of the sources within reach, and a source of a higher priority wins
        over a closer time of a lower one. The grid has priority -1, the others 0. Hold Cmd or Ctrl during a drag to
        turn snapping around.
      </p>
      <TryThis
        steps={[
          'Drag a clip near a marker and another clip edge at once: the marker wins. Turn off "Markers first" and the closer one wins.',
          'Zoom in until the grid is dense: clip edges and the playhead still win over a closer grid line.',
          'Turn off every source and drag a clip: it moves freely.',
          'Move the snap distance to 30 px: edges snap from further away.',
          'Each guide is colored by its source: markers orange, Items blue, the playhead red, the grid gray.',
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
          <SnapReadout view={view} />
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
