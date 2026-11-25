import {
  type AnyItem,
  type AnyTrack,
  type Constraint,
  durationConstraint,
  frames,
  Timeline,
  useCreateTimeline,
  useCreateView,
  usePlaying,
  useSelection,
  useTimeline,
  type View,
} from '@timelined/react';
import { type ReactNode, useState } from 'react';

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
  { id: 'cut', trackId: 'video', start: 330, label: 'Cut', type: 'marker' },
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

function Marker({ item }: { item: AnyItem }): ReactNode {
  return <Timeline.Item className="marker">{item.label}</Timeline.Item>;
}

const itemComponents = { default: Clip, title: Title, audio: AudioClip, marker: Marker };

/** Nothing starts before the first frame: a move or a resize of the start stops there. */
const notBeforeStart: Constraint = {
  key: 'not-before-start',
  apply: proposal =>
    proposal.kind === 'split' || (proposal.kind === 'resize' && proposal.edge === 'end')
      ? proposal
      : { ...proposal, delta: Math.max(proposal.delta, -Math.min(...proposal.items.map(item => item.start))) },
};

/** A split cuts at the frame that is showing: the Clock is between two frames while it plays. */
const splitOnFrames: Constraint = {
  key: 'split-on-frames',
  apply: proposal => (proposal.kind === 'split' ? { ...proposal, at: Math.floor(proposal.at) } : proposal),
};

/** Titles and audio stay on their own Tracks. */
const itemTypes = { title: { options: { trackChangeable: false } }, audio: { options: { trackChangeable: false } } };

/** Every clip stays at least half a second long, in place of the default of one frame. */
const constraints = (defaults: readonly Constraint[]): Constraint[] => [
  // First, so the minimum duration is checked at the frame where the cut is.
  splitOnFrames,
  ...defaults.filter(constraint => constraint.key !== 'duration'),
  durationConstraint({ min: FPS / 2 }),
  notBeforeStart,
];

function Transport({ view }: { view: View }): ReactNode {
  const timeline = useTimeline();
  const playing = usePlaying();
  const [snap, setSnap] = useState(true);
  const { ids } = useSelection();

  const addTitle = (): void => {
    const id = crypto.randomUUID();
    // The frame that is showing: the Clock is between two frames while it plays.
    // Not before the first frame, where the Constraint of this page would stop every edit of the title.
    const start = Math.max(0, Math.floor(timeline.now()));
    timeline.transact(tx => tx.addItem({ id, trackId: 'titles', start, duration: 60, label: 'Title', type: 'title' }));
    timeline.commands.select({ ids: [id] });
  };

  const removeSelected = (): void => {
    timeline.transact(tx => {
      for (const id of ids) {
        tx.removeItem(id);
      }
    });
  };

  return (
    <div className="toolbar">
      <button type="button" onClick={() => timeline.commands.seek({ time: 0 })}>
        To start
      </button>
      <button type="button" onClick={() => timeline.commands.togglePlay()}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <Timeline.Time />
      <button type="button" onClick={addTitle}>
        Add title at playhead
      </button>
      <button type="button" disabled={ids.length === 0} onClick={() => timeline.commands.move({ delta: -1 })}>
        One frame earlier
      </button>
      <button type="button" disabled={ids.length === 0} onClick={() => timeline.commands.move({ delta: 1 })}>
        One frame later
      </button>
      <button type="button" disabled={ids.length === 0} onClick={() => timeline.commands.split({})}>
        Split at playhead
      </button>
      <button type="button" disabled={ids.length === 0} onClick={removeSelected}>
        Remove
      </button>
      <button type="button" onClick={() => view.zoomBy(0.8)}>
        Zoom out
      </button>
      <button type="button" onClick={() => view.zoomBy(1.25)}>
        Zoom in
      </button>
      <label>
        <input
          type="checkbox"
          checked={snap}
          onChange={event => {
            setSnap(event.target.checked);
            view.setOptions({ snap: event.target.checked });
          }}
        />
        Snap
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
  });
  // 2 px per frame at first, and at most 40 px per frame.
  const view = useCreateView(timeline, { defaultViewport: { zoom: 2 }, minZoom: 0.2, maxZoom: 40 });
  return (
    <main>
      <h1>Video editor</h1>
      <p>
        Times are frames at {FPS} frames per second. Zoom in until the ruler shows single frames. A click on the ruler
        moves the playhead, and a new title starts there. A drag on the edge of a clip resizes it: clips stay at least
        half a second long, and nothing starts before the first frame. A drag snaps to the edges of other clips, the
        playhead and the ruler&apos;s ticks; holding Cmd or Ctrl turns that around while it is held. Alt with the left
        or right arrow key nudges the selected clips by a frame, and by ten frames with Shift. Alt+Enter or F2 grabs
        them: then [ and ] pick the start or the end, \ the whole clip, the arrow keys move it, Enter drops it and
        Escape puts it back. S splits the selected clips at the playhead, unless a part would be shorter than half a
        second. Titles and audio cannot leave their Tracks. Cmd or Ctrl with a click adds a clip to the selection or
        takes it out, Shift with a click selects the clips between, and Shift with an arrow key extends the selection.
      </p>
      <Timeline.Provider timeline={timeline}>
        <Transport view={view} />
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
