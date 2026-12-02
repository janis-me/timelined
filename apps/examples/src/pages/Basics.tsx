import {
  type AnyItem,
  type AnyTrack,
  type CommandsOf,
  Timeline,
  type TimelineInstance,
  useCreateView,
  usePlaying,
  useSelection,
  useTimeline,
  useViewport,
  type View,
} from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import { type ReactNode, useState } from 'react';

// Made once, outside of a render: new Plugin objects would set up again and start over.
const plugins = editorPreset();

/** The Timeline of the page, with the Commands of its Plugins, for the components below its Provider. */
type BasicsTimeline = TimelineInstance<AnyItem, CommandsOf<typeof plugins>>;

const tracks: AnyTrack[] = [{ id: 'video' }, { id: 'audio' }, { id: 'music', parentId: 'audio' }];

const trackNames: Record<string, string> = { video: 'Video', audio: 'Audio', music: 'Music' };

const initialItems: AnyItem[] = [
  { id: 'intro', trackId: 'video', start: 0, duration: 1500, label: 'Intro' },
  { id: 'scene', trackId: 'video', start: 1500, duration: 2500, label: 'Scene' },
  { id: 'title', trackId: 'video', start: 4500, label: 'Title', type: 'marker' },
  { id: 'voice', trackId: 'audio', start: 500, duration: 3000, label: 'Voice' },
  { id: 'theme', trackId: 'music', start: 0, duration: 5000, label: 'Theme' },
];

function Marker({ item }: { item: AnyItem }): ReactNode {
  return <Timeline.Item className="marker">{item.label}</Timeline.Item>;
}

const itemComponents = { marker: Marker };

/** Lives outside the Root and still reads and changes the Timeline, through the Provider. */
function Toolbar(): ReactNode {
  const timeline = useTimeline<BasicsTimeline>();
  const { ids } = useSelection();
  const playing = usePlaying();

  const addClip = (): void => {
    const id = crypto.randomUUID();
    timeline.transact(tx => tx.addItem({ id, trackId: 'video', start: 5000, duration: 1000, label: 'New' }));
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
      <button type="button" onClick={addClip}>
        Add clip
      </button>
      <button type="button" disabled={ids.length === 0} onClick={() => timeline.commands.move({ delta: -250 })}>
        Earlier
      </button>
      <button type="button" disabled={ids.length === 0} onClick={() => timeline.commands.move({ delta: 250 })}>
        Later
      </button>
      <button type="button" disabled={ids.length === 0} onClick={() => timeline.commands.move({ trackDelta: -1 })}>
        Up
      </button>
      <button type="button" disabled={ids.length === 0} onClick={() => timeline.commands.move({ trackDelta: 1 })}>
        Down
      </button>
      <button type="button" disabled={ids.length === 0} onClick={removeSelected}>
        Remove
      </button>
      <button type="button" onClick={() => timeline.commands.togglePlay()}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <Timeline.Time />
      <span>Selection: {ids.length > 0 ? ids.join(', ') : 'nothing'}</span>
    </div>
  );
}

function ViewControls({ view }: { view: View }): ReactNode {
  const { start, zoom } = useViewport(view);
  return (
    <div className="toolbar">
      <button type="button" onClick={() => view.panBy(-100)}>
        Pan left
      </button>
      <button type="button" onClick={() => view.panBy(100)}>
        Pan right
      </button>
      <button type="button" onClick={() => view.zoomBy(0.8)}>
        Zoom out
      </button>
      <button type="button" onClick={() => view.zoomBy(1.25)}>
        Zoom in
      </button>
      <span>
        Start: {Math.round(start)}, zoom: {zoom.toFixed(3)} px per ms
      </span>
    </div>
  );
}

function Header({ track, level }: { track: AnyTrack; level: number }): ReactNode {
  const timeline = useTimeline<BasicsTimeline>();
  const hasChildren = tracks.some(other => other.parentId === track.id);
  return (
    <Timeline.TrackHeader style={{ paddingInlineStart: level * 12 }}>
      {hasChildren ? (
        <button
          type="button"
          aria-expanded={!track.collapsed}
          onClick={() => timeline.transact(tx => tx.updateTrack(track.id, { collapsed: !track.collapsed }))}
        >
          {track.collapsed ? '+' : '-'}
        </button>
      ) : null}
      {trackNames[track.id]}
    </Timeline.TrackHeader>
  );
}

/** Creates the View itself, so that the controls outside the Root can use it. */
function Editor(): ReactNode {
  const view = useCreateView(useTimeline(), { minZoom: 0.02, maxZoom: 1 });
  return (
    <>
      <ViewControls view={view} />
      <Timeline.Root className="timeline" view={view} itemComponents={itemComponents}>
        <Timeline.Ruler />
        <Timeline.Tracks>
          {({ track, level }) => (
            <Timeline.Track>
              {track ? <Header track={track} level={level} /> : null}
              <Timeline.TrackLane />
            </Timeline.Track>
          )}
        </Timeline.Tracks>
        <Timeline.Playhead />
      </Timeline.Root>
    </>
  );
}

/** Controlled Items, Tracks in a tree, a custom Item component, and controls outside the Root. */
export function Basics(): ReactNode {
  const [items, setItems] = useState(initialItems);
  return (
    <main>
      <h1>Basics</h1>
      <p>
        Click an Item to select it, and drag it to move it in time or to another Track. Escape cancels the drag. Click
        the empty part of a lane to clear the Selection. Scroll sideways over a lane or drag with the middle button to
        pan, and pinch or hold Ctrl and scroll to zoom. Click or drag on the ruler to move the playhead. With the focus
        on an Item, the arrow keys go to its neighbours, Enter adds it to the Selection or takes it out, Alt with the up
        or down arrow moves the selected Items to the Track above or below, Delete removes them, and Space plays and
        pauses. The keys work from a click inside the Timeline until a click outside it.
      </p>
      <Timeline.Provider items={items} onItemsChange={setItems} defaultTracks={tracks} plugins={plugins}>
        <Toolbar />
        <Editor />
      </Timeline.Provider>
      <pre>{items.map(item => `${item.id}: ${item.start}`).join('\n')}</pre>
    </main>
  );
}
