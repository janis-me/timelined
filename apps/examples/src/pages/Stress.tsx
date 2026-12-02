import { type AnyItem, type AnyTrack, Timeline, type TimelineInstance, useTimeline } from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import { type ReactNode, useEffect, useState } from 'react';

// Made once, outside of a render: new Plugin objects would set up again and start over.
const plugins = editorPreset();

const sizes = [
  { label: '10,000 Items on 20 Tracks', tracks: 20, itemsPerTrack: 500 },
  { label: '100,000 Items on 100 Tracks', tracks: 100, itemsPerTrack: 1000 },
  { label: '1,000,000 Items on 200 Tracks', tracks: 200, itemsPerTrack: 5000 },
] as const;

type Size = (typeof sizes)[number];

/** Numbers that look random and are the same on every load, so two runs can be compared. */
function randomNumbers(seed: number): (below: number) => number {
  let state = seed;
  return below => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((state / 2_147_483_648) * below);
  };
}

/** On each Track, clips of 0.2 to 2 seconds, one after the other with gaps of up to half a second. */
function createData({ tracks, itemsPerTrack }: Size): { tracks: AnyTrack[]; items: AnyItem[] } {
  const random = randomNumbers(1);
  const items: AnyItem[] = [];
  for (let track = 0; track < tracks; track++) {
    let start = random(500);
    for (let item = 0; item < itemsPerTrack; item++) {
      const duration = 200 + random(1800);
      items.push({ id: `${track}-${item}`, trackId: `track-${track}`, start, duration, label: `${item}` });
      start += duration + random(500);
    }
  }
  return { tracks: Array.from({ length: tracks }, (_, track) => ({ id: `track-${track}` })), items };
}

/** The time between frames and the number of Item elements in the page, measured twice a second. */
function Stats(): ReactNode {
  const [stats, setStats] = useState({ frameMs: 0, elements: 0 });
  useEffect(() => {
    let frames = 0;
    let since = performance.now();
    let frame = requestAnimationFrame(function count(now) {
      frames++;
      if (now - since >= 500) {
        const elements = document.querySelectorAll('[data-timelined="item"]').length;
        setStats({ frameMs: (now - since) / frames, elements });
        frames = 0;
        since = now;
      }
      frame = requestAnimationFrame(count);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <span>
      {stats.elements} Item elements in the page, {stats.frameMs.toFixed(1)} ms per frame
    </span>
  );
}

/** Moves `count` random Items by a tenth of a second, in one Transaction. */
function moveItems(timeline: TimelineInstance, size: Size, count: number): void {
  const random = randomNumbers(Date.now());
  timeline.transact(tx => {
    for (let moved = 0; moved < count; moved++) {
      const id = `${random(size.tracks)}-${random(size.itemsPerTrack)}`;
      const item = timeline.getItem(id);
      if (item) {
        tx.updateItem(id, { start: item.start + 100 });
      }
    }
  });
}

/** Buttons that move Items, with the time from the click to the second frame after it. */
function EditButtons({ size }: { size: Size }): ReactNode {
  const timeline = useTimeline();
  const [lastMs, setLastMs] = useState<number | null>(null);

  const onMove = (count: number): void => {
    // biome-ignore lint/nursery/useReactCompiler: this runs in a click handler, not during a render
    const started = performance.now();
    moveItems(timeline, size, count);
    requestAnimationFrame(() => requestAnimationFrame(() => setLastMs(performance.now() - started)));
  };

  return (
    <div className="toolbar">
      {[1, 100, 10_000].map(count => (
        <button key={count} type="button" onClick={() => onMove(count)}>
          Move {count.toLocaleString('en')} random Items
        </button>
      ))}
      {lastMs === null ? null : <span>The last move took {lastMs.toFixed(0)} ms</span>}
    </div>
  );
}

/** With `controlled`, the Items are state of this component, as in most React apps. */
function StressTimeline({ size, controlled }: { size: Size; controlled: boolean }): ReactNode {
  const [data] = useState(() => createData(size));
  const [items, setItems] = useState(data.items);
  const itemProps = controlled ? { items, onItemsChange: setItems } : { defaultItems: data.items };
  return (
    <Timeline.Provider {...itemProps} defaultTracks={data.tracks} plugins={plugins}>
      <EditButtons size={size} />
      <Timeline.Root className="timeline" defaultViewport={{ zoom: 0.05 }}>
        <Timeline.Ruler />
        <Timeline.Tracks>
          {({ track }) => (
            <Timeline.Track>
              <Timeline.TrackHeader>{track?.id}</Timeline.TrackHeader>
              <Timeline.TrackLane />
            </Timeline.Track>
          )}
        </Timeline.Tracks>
      </Timeline.Root>
    </Timeline.Provider>
  );
}

/** A Timeline with many Items, to see how panning, zooming, the page scroll and edits hold up. */
export function Stress(): ReactNode {
  const [size, setSize] = useState<Size>(sizes[0]);
  const [controlled, setControlled] = useState(false);
  const [inPanel, setInPanel] = useState(false);
  return (
    <main>
      <h1>Stress test</h1>
      <div className="toolbar">
        {sizes.map(option => (
          <button key={option.label} type="button" disabled={option === size} onClick={() => setSize(option)}>
            {option.label}
          </button>
        ))}
        <label>
          <input type="checkbox" checked={controlled} onChange={event => setControlled(event.target.checked)} />
          Controlled Items
        </label>
        <label>
          <input type="checkbox" checked={inPanel} onChange={event => setInPanel(event.target.checked)} />
          In a panel that scrolls
        </label>
        <Stats />
      </div>
      {/* The key makes a new Timeline for each size and mode. */}
      <div className={inPanel ? 'panel' : undefined} key={`${size.label} ${controlled} ${inPanel}`}>
        <StressTimeline size={size} controlled={controlled} />
      </div>
    </main>
  );
}
