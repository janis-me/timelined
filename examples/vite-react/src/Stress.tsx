import { type AnyItem, type AnyTrack, Timeline, useCreateTimeline } from '@timelined/react';
import { type ReactNode, useEffect, useState } from 'react';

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

function StressTimeline({ size }: { size: Size }): ReactNode {
  const [data] = useState(() => createData(size));
  const timeline = useCreateTimeline({ defaultItems: data.items, defaultTracks: data.tracks });
  return (
    <Timeline.Root className="timeline" timeline={timeline} defaultViewport={{ zoom: 0.05 }}>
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
  );
}

/** A Timeline with many Items, to see how panning, zooming and the page scroll hold up. */
export function Stress(): ReactNode {
  const [size, setSize] = useState<Size>(sizes[0]);
  return (
    <main>
      <h1>timelined: stress test</h1>
      <p>
        <a href="#example">Back to the example</a>
      </p>
      <div className="toolbar">
        {sizes.map(option => (
          <button key={option.label} type="button" disabled={option === size} onClick={() => setSize(option)}>
            {option.label}
          </button>
        ))}
        <Stats />
      </div>
      {/* The key makes a new Timeline for each size. */}
      <StressTimeline key={size.label} size={size} />
    </main>
  );
}
