import {
  type CommandsOf,
  type Item,
  type Plugin,
  Timeline,
  type TimelineInstance,
  type Track,
  useCreateTimeline,
  usePlaying,
  usePreviewItem,
  useSelection,
  useTimeline,
} from '@timelined/react';
import { type Constraint, editingPlugin, type ItemPatch } from '@timelined/react/plugins';
import { editorPreset } from '@timelined/react/presets';
import type { ReactNode } from 'react';
import { TryThis } from '../TryThis';

const tracks: Track[] = [{ id: 'voice' }, { id: 'music' }];

const trackNames: Record<string, string> = { voice: 'Voice', music: 'Music' };

/**
 * A region plays a part of a recording: from `offset` into it, for its duration. `seed` stands for the samples of the
 * recording, and `length` is how long the recording is. All in milliseconds.
 */
interface Region extends Item {
  seed: number;
  offset: number;
  length: number;
}

const regions: Region[] = [
  { id: 'intro', trackId: 'voice', start: 500, duration: 4200, label: 'Intro', seed: 3, offset: 800, length: 6000 },
  {
    id: 'question',
    trackId: 'voice',
    start: 5200,
    duration: 2600,
    label: 'Question',
    seed: 11,
    offset: 0,
    length: 4000,
  },
  {
    id: 'answer',
    trackId: 'voice',
    start: 8300,
    duration: 6400,
    label: 'Answer',
    seed: 27,
    offset: 1000,
    length: 9000,
  },
  { id: 'bed', trackId: 'music', start: 0, duration: 9000, label: 'Bed', seed: 5, offset: 0, length: 20_000 },
  { id: 'sting', trackId: 'music', start: 13_500, duration: 2500, label: 'Sting', seed: 42, offset: 0, length: 2500 },
];

/** An Item component gets the loose Item type, so the fields of the app are checked before they are read. */
function isRegion(item: Item): item is Region {
  return 'seed' in item && 'offset' in item && 'length' in item;
}

/** The distance in milliseconds between two points of a waveform. */
const STEP = 25;

const paths = new Map<string, string>();

/**
 * The outline of a whole recording, mirrored around the middle, with x in milliseconds and y from 0 to 100. A region
 * shows its part of it, so a trim reveals or hides sound instead of stretching it.
 */
function waveformPath(seed: number, length: number): string {
  const name = `${seed}:${length}`;
  const known = paths.get(name);
  if (known) {
    return known;
  }
  let state = seed;
  const count = Math.ceil(length / STEP) + 1;
  const levels = Array.from({ length: count }, (_, index) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    const noise = state / 2_147_483_648;
    // A slow swell under the noise, so the recording has louder and quieter parts.
    const swell = 0.55 + 0.45 * Math.sin((index * STEP * Math.PI) / (1500 + (seed % 5) * 400));
    return 4 + 44 * noise * swell;
  });
  const top = levels.map((level, index) => `${index * STEP},${(50 - level).toFixed(1)}`);
  const bottom = levels.map((level, index) => `${index * STEP},${(50 + level).toFixed(1)}`).reverse();
  const path = `M${top.join(' L')} L${bottom.join(' L')} Z`;
  paths.set(name, path);
  return path;
}

/** The part of the recording that the region plays, cut out of the whole waveform by the view box of the drawing. */
function RegionItem({ item }: { item: Item }): ReactNode {
  // As a trim shows it while it goes on, so the sound stays in place during the drag and not only after it.
  const shown = usePreviewItem(item.id) ?? item;
  if (!(isRegion(item) && isRegion(shown))) {
    return <Timeline.Item>{item.label}</Timeline.Item>;
  }
  return (
    <Timeline.Item className="region">
      <svg viewBox={`${shown.offset} 0 ${shown.duration ?? 0} 100`} preserveAspectRatio="none" aria-hidden="true">
        <path d={waveformPath(item.seed, item.length)} />
      </svg>
      <span className="region-label">{item.label}</span>
      <Timeline.ResizeHandle edge="start" />
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

const itemComponents = { default: RegionItem };

/** A trim stays inside the recording: the start cannot go before its beginning, and the end not after its end. */
const insideRecording: Constraint<Region> = {
  key: 'inside-recording',
  apply: proposal => {
    if (proposal.kind !== 'resize') {
      return proposal;
    }
    const room =
      proposal.edge === 'start'
        ? Math.max(proposal.delta, -Math.min(...proposal.items.map(region => region.offset)))
        : Math.min(
            proposal.delta,
            Math.min(...proposal.items.map(region => region.length - region.offset - (region.duration ?? 0))),
          );
    return { ...proposal, delta: room };
  },
};

const constraints = (defaults: readonly Constraint<Region>[]): Constraint<Region>[] => [...defaults, insideRecording];

/** The right part of a split plays on from where the left part stops. */
const itemTypes = {
  default: {
    onSplit: (region: Region, at: number): [ItemPatch<Region>, ItemPatch<Region>] => [
      {},
      { offset: region.offset + (at - region.start) },
    ],
  },
};

/**
 * A trim of the start moves the start in time and must move the offset into the recording with it, or the sound would
 * slide under the region. The hook runs in the Transaction of the trim, so both change together. It tells a trim by
 * its shape, a new start with the same end, so a change of code that has that shape moves the offset too. It does not
 * run for an undo or a change of a collaborator, whose diff has the offset already.
 */
const keepSoundInPlace: Plugin<Region> = {
  name: 'keep-sound-in-place',
  beforeCommit(tx) {
    for (const [id, [from, to]] of Object.entries(tx.diff().items.updated)) {
      const fromEnd = from.start + (from.duration ?? 0);
      const toEnd = to.start + (to.duration ?? 0);
      const offset = from.offset + (to.start - from.start);
      // A trim of the start keeps the end. A move changes both, and keeps the offset.
      if (to.start !== from.start && toEnd === fromEnd && to.offset !== offset) {
        tx.updateItem(id, { offset });
      }
    }
  },
};

const plugins = [...editorPreset({ editing: editingPlugin({ constraints }) }), keepSoundInPlace];

/** The Timeline of the page, with the Commands of its Plugins, for the components below its Provider. */
type AudioTimeline = TimelineInstance<Item, CommandsOf<typeof plugins>>;

function Transport(): ReactNode {
  const timeline = useTimeline<AudioTimeline>();
  const playing = usePlaying();
  const { ids } = useSelection();
  return (
    <div className="toolbar">
      <button type="button" onClick={() => timeline.commands.togglePlay()}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <Timeline.Time />
      <button type="button" disabled={ids.length === 0} onClick={() => timeline.commands.split({})}>
        Split at the playhead
      </button>
    </div>
  );
}

/** Regions on two Tracks, each playing a part of a recording. Times are milliseconds. */
export function Audio(): ReactNode {
  const timeline = useCreateTimeline({
    defaultItems: regions,
    defaultTracks: tracks,
    itemTypes,
    plugins,
  });
  return (
    <main>
      <h1>Audio</h1>
      <p>Each region plays a part of a recording.</p>
      <TryThis
        steps={[
          'Trim the start of a region: the sound stays in place.',
          'Trim past the start of the recording: it stops there.',
          'Split a region: the right part goes on with the same sound.',
        ]}
      />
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
          <Timeline.SnapGuide />
          <Timeline.Playhead />
        </Timeline.Root>
      </Timeline.Provider>
    </main>
  );
}
