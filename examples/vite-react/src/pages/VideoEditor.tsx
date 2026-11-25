import { history } from '@timelined/history';
import {
  type AnyItem,
  type AnyTrack,
  type Constraint,
  durationConstraint,
  frames,
  overwrite,
  type Plugin,
  Timeline,
  useCreateTimeline,
  useCreateView,
  usePlaying,
  useSelection,
  useTimeline,
  useValue,
} from '@timelined/react';
import { type ReactNode, useEffect, useState } from 'react';
import { TryThis } from '../TryThis';

const FPS = 30;

const tracks: AnyTrack[] = [{ id: 'titles' }, { id: 'video' }, { id: 'audio' }];

const trackNames: Record<string, string> = { titles: 'Titles', video: 'Video', audio: 'Audio' };

// Every time is a frame.
const items: AnyItem[] = [
  { id: 'opening', trackId: 'video', start: 0, duration: 90, label: 'Opening' },
  { id: 'interview', trackId: 'video', start: 90, duration: 240, label: 'Interview' },
  { id: 'b-roll', trackId: 'video', start: 330, duration: 150, label: 'B-roll' },
  { id: 'closing', trackId: 'video', start: 480, duration: 120, label: 'Closing' },
  { id: 'name', trackId: 'titles', start: 105, duration: 75, label: 'Name', type: 'title' },
  { id: 'credits', trackId: 'titles', start: 510, duration: 90, label: 'Credits', type: 'title' },
  { id: 'music', trackId: 'audio', start: 0, duration: 600, label: 'Music', type: 'audio' },
];

/** A clip with a handle at each edge that a drag resizes it with. */
function Clip({ item, className }: { item: AnyItem; className?: string }): ReactNode {
  return (
    <Timeline.Item className={className}>
      <Timeline.ResizeHandle edge="start" />
      {item.label}
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

function Title({ item }: { item: AnyItem }): ReactNode {
  return <Clip item={item} className="title" />;
}

function AudioClip({ item }: { item: AnyItem }): ReactNode {
  return <Clip item={item} className="audio" />;
}

const itemComponents = { default: Clip, title: Title, audio: AudioClip };

/** Titles and audio stay on their own Tracks. */
const itemTypes = { title: { options: { trackChangeable: false } }, audio: { options: { trackChangeable: false } } };

/** Nothing starts before the first frame: a move or a resize of the start stops there. */
const notBeforeStart: Constraint = {
  key: 'not-before-start',
  apply: proposal =>
    proposal.kind === 'split' || (proposal.kind === 'resize' && proposal.edge === 'end')
      ? proposal
      : {
          ...proposal,
          delta: Math.max(
            proposal.delta,
            -proposal.items.reduce((first, item) => Math.min(first, item.start), Infinity),
          ),
        },
};

/** A split cuts at the frame that is showing: the Clock is between two frames while it plays. */
const splitOnFrames: Constraint = {
  key: 'split-on-frames',
  apply: proposal => (proposal.kind === 'split' ? { ...proposal, at: Math.floor(proposal.at) } : proposal),
};

/** Every clip stays at least half a second long, in place of the default of one frame. */
const constraints = (defaults: readonly Constraint[]): Constraint[] => [
  // First, so the minimum duration is checked at the frame where the cut is.
  splitOnFrames,
  ...defaults.filter(constraint => constraint.key !== 'duration'),
  durationConstraint({ min: FPS / 2 }),
  notBeforeStart,
];

/** Made once for the page: a new Plugin object would be a new history, with an empty stack. */
const undo = history();

const plugins = (defaults: readonly Plugin[]): Plugin[] => [...defaults, undo];

function Transport({ snap, onSnapChange }: { snap: boolean; onSnapChange: (snap: boolean) => void }): ReactNode {
  const timeline = useTimeline();
  const { canUndo, canRedo } = useValue(undo.state);
  const [overwriting, setOverwriting] = useState(false);
  // A clip that is dropped on others cuts them, as the overwrite of an editor does.
  useEffect(() => (overwriting ? timeline.beforeCommit(overwrite()) : undefined), [timeline, overwriting]);
  const playing = usePlaying();
  const { ids } = useSelection();

  const addTitle = (): void => {
    const id = crypto.randomUUID();
    // The frame that is showing, and not before the first frame, where the Constraints would stop every edit.
    const start = Math.max(0, Math.floor(timeline.now()));
    timeline.transact(tx => tx.addItem({ id, trackId: 'titles', start, duration: 60, label: 'Title', type: 'title' }));
    timeline.commands.select({ ids: [id] });
  };

  return (
    <div className="toolbar">
      <button type="button" onClick={() => timeline.commands.togglePlay()}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <Timeline.Time />
      <button type="button" disabled={!canUndo} onClick={() => undo.undo()}>
        Undo
      </button>
      <button type="button" disabled={!canRedo} onClick={() => undo.redo()}>
        Redo
      </button>
      <button type="button" onClick={addTitle}>
        Add title
      </button>
      <button type="button" disabled={ids.length === 0} onClick={() => timeline.commands.split({})}>
        Split
      </button>
      <button type="button" disabled={ids.length === 0} onClick={() => timeline.commands.remove()}>
        Delete
      </button>
      <label>
        <input type="checkbox" checked={snap} onChange={event => onSnapChange(event.target.checked)} />
        Snap
      </label>
      <label>
        <input type="checkbox" checked={overwriting} onChange={event => setOverwriting(event.target.checked)} />
        Overwrite
      </label>
    </div>
  );
}

/** A cut of 20 seconds at 30 frames per second. Times are frames, and the Ruler and the time show timecode. */
export function VideoEditor(): ReactNode {
  const timeline = useCreateTimeline({
    timeModel: frames({ fps: FPS }),
    defaultItems: items,
    defaultTracks: tracks,
    constraints,
    itemTypes,
    plugins,
  });
  const [snap, setSnap] = useState(true);
  // 2 px per frame at first, and at most 40 px per frame.
  const view = useCreateView(timeline, { defaultViewport: { zoom: 2 }, minZoom: 0.2, maxZoom: 40, snap });
  return (
    <main>
      <h1>Video editor</h1>
      <p>Clips at {FPS} frames per second.</p>
      <TryThis
        steps={[
          'Drag a clip near another: it snaps. Hold Cmd or Ctrl to drag freely.',
          'Drag the edge of a clip to trim it.',
          'Select a clip, click the Ruler and press S to split.',
          'Turn on Overwrite and drop a clip on another: the covered part is cut.',
          'Undo with Cmd or Ctrl and Z, redo with Shift added.',
        ]}
      />
      <Timeline.Provider timeline={timeline}>
        <Transport snap={snap} onSnapChange={setSnap} />
        <Timeline.Root className="timeline" view={view} itemComponents={itemComponents}>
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
