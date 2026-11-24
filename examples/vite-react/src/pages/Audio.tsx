import { type AnyItem, type AnyTrack, Timeline, useCreateTimeline, usePlaying, useTimeline } from '@timelined/react';
import type { ReactNode } from 'react';

const tracks: AnyTrack[] = [{ id: 'voice' }, { id: 'music' }];

const trackNames: Record<string, string> = { voice: 'Voice', music: 'Music' };

/** A region of audio. `seed` stands for its samples: the waveform is made from it. */
interface Region extends AnyItem {
  seed: number;
}

const regions: Region[] = [
  { id: 'intro', trackId: 'voice', start: 500, duration: 4200, label: 'Intro', seed: 3 },
  { id: 'question', trackId: 'voice', start: 5200, duration: 2600, label: 'Question', seed: 11 },
  { id: 'answer', trackId: 'voice', start: 8300, duration: 6400, label: 'Answer', seed: 27 },
  { id: 'bed', trackId: 'music', start: 0, duration: 9000, label: 'Bed', seed: 5 },
  { id: 'sting', trackId: 'music', start: 13_500, duration: 2500, label: 'Sting', seed: 42 },
];

/** An Item component gets the loose Item type, so the field of the app is checked before it is read. */
function isRegion(item: AnyItem): item is Region {
  return 'seed' in item;
}

const POINTS = 240;

const paths = new Map<number, string>();

/** The outline of a waveform in a box of 240 by 100, mirrored around the middle. The same seed gives the same shape. */
function waveformPath(seed: number): string {
  const known = paths.get(seed);
  if (known) {
    return known;
  }
  let state = seed;
  const levels = Array.from({ length: POINTS }, (_, index) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    const noise = state / 2_147_483_648;
    // A slow swell under the noise, so the shape has louder and quieter parts.
    const swell = 0.55 + 0.45 * Math.sin((index / POINTS) * Math.PI * (2 + (seed % 5)));
    return 4 + 44 * noise * swell;
  });
  const top = levels.map((level, index) => `${index},${(50 - level).toFixed(1)}`);
  const bottom = levels.map((level, index) => `${index},${(50 + level).toFixed(1)}`).reverse();
  const path = `M${top.join(' L')} L${bottom.join(' L')} Z`;
  // Kept, because a region renders again whenever the Items change.
  paths.set(seed, path);
  return path;
}

/** The waveform fills the Item and stretches with it, because the drawing keeps no aspect ratio. */
function RegionItem({ item }: { item: AnyItem }): ReactNode {
  return (
    <Timeline.Item className="region">
      <svg viewBox={`0 0 ${POINTS - 1} 100`} preserveAspectRatio="none" aria-hidden="true">
        <path d={waveformPath(isRegion(item) ? item.seed : 0)} />
      </svg>
      <span className="region-label">{item.label}</span>
    </Timeline.Item>
  );
}

const itemComponents = { default: RegionItem };

function Transport(): ReactNode {
  const timeline = useTimeline();
  const playing = usePlaying();
  return (
    <div className="toolbar">
      <button type="button" onClick={() => timeline.commands.seek({ time: 0 })}>
        To start
      </button>
      <button type="button" onClick={() => timeline.commands.togglePlay()}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <Timeline.Time />
    </div>
  );
}

/** Regions on two Tracks, each drawn by a component of the app. Times are milliseconds. */
export function Audio(): ReactNode {
  const timeline = useCreateTimeline<Region>({ defaultItems: regions, defaultTracks: tracks });
  return (
    <main>
      <h1>Audio</h1>
      <p>
        Every region draws its own waveform. Pinch, or hold Ctrl and scroll, to zoom: the waveform stretches with its
        region. No sound is played here, the clock only counts time.
      </p>
      <Timeline.Provider timeline={timeline}>
        <Transport />
        <Timeline.Root
          className="timeline tall"
          defaultViewport={{ zoom: 0.06 }}
          minZoom={0.005}
          maxZoom={2}
          itemComponents={itemComponents}
        >
          <Timeline.Ruler />
          <Timeline.Tracks>
            {({ track }) => (
              <Timeline.Track>
                <Timeline.TrackHeader>{track ? trackNames[track.id] : null}</Timeline.TrackHeader>
                <Timeline.TrackLane />
              </Timeline.Track>
            )}
          </Timeline.Tracks>
          <Timeline.Playhead />
        </Timeline.Root>
      </Timeline.Provider>
    </main>
  );
}
