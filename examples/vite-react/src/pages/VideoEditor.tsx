import {
  type AnyItem,
  type AnyTrack,
  frames,
  Timeline,
  useCreateTimeline,
  useCreateView,
  usePlaying,
  useSelection,
  useTimeline,
  type View,
} from '@timelined/react';
import type { ReactNode } from 'react';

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

function Title({ item }: { item: AnyItem }): ReactNode {
  return <Timeline.Item className="title">{item.label}</Timeline.Item>;
}

function AudioClip({ item }: { item: AnyItem }): ReactNode {
  return <Timeline.Item className="audio">{item.label}</Timeline.Item>;
}

function Marker({ item }: { item: AnyItem }): ReactNode {
  return <Timeline.Item className="marker">{item.label}</Timeline.Item>;
}

const itemComponents = { title: Title, audio: AudioClip, marker: Marker };

function Transport({ view }: { view: View }): ReactNode {
  const timeline = useTimeline();
  const playing = usePlaying();
  const { ids } = useSelection();

  const addTitle = (): void => {
    const id = crypto.randomUUID();
    // The frame that is showing: the Clock is between two frames while it plays.
    const start = Math.floor(timeline.now());
    timeline.transact(tx => tx.addItem({ id, trackId: 'titles', start, duration: 60, label: 'Title', type: 'title' }));
    timeline.commands.select({ ids: [id] });
  };
  const nudge = (by: number): void => {
    timeline.transact(tx => {
      for (const id of ids) {
        const item = timeline.getItem(id);
        if (item) {
          tx.updateItem(id, { start: Math.max(0, item.start + by) });
        }
      }
    });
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
      <button type="button" disabled={ids.length === 0} onClick={() => nudge(-1)}>
        One frame earlier
      </button>
      <button type="button" disabled={ids.length === 0} onClick={() => nudge(1)}>
        One frame later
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
    </div>
  );
}

/** A cut of 20 seconds at 30 frames per second. Times are frames, and the Ruler and the time show timecode. */
export function VideoEditor(): ReactNode {
  const timeline = useCreateTimeline({ timeModel: frames({ fps: FPS }), defaultItems: items, defaultTracks: tracks });
  // 2 px per frame at first, and at most 40 px per frame.
  const view = useCreateView(timeline, { defaultViewport: { zoom: 2 }, minZoom: 0.2, maxZoom: 40 });
  return (
    <main>
      <h1>Video editor</h1>
      <p>
        Times are frames at {FPS} frames per second. Zoom in until the ruler shows single frames. A click on the ruler
        moves the playhead, and a new title starts there.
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
          <Timeline.Playhead />
        </Timeline.Root>
      </Timeline.Provider>
    </main>
  );
}
