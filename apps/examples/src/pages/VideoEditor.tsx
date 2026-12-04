import {
  type Binding,
  type CommandsOf,
  frames,
  type Item,
  type KeyMode,
  type Plugin,
  Timeline,
  type TimelineInstance,
  type Track,
  useCreateTimeline,
  useCreateView,
  usePlaying,
  useSelection,
  useTimeline,
  useValue,
} from '@timelined/react';
import {
  type Constraint,
  durationConstraint,
  type EditingCommands,
  editingPlugin,
  historyPlugin,
  overwritePlugin,
  type SelectionCommands,
} from '@timelined/react/plugins';
import { editorPreset } from '@timelined/react/presets';
import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react';
import { TryThis } from '../TryThis';

const FPS = 30;

const tracks: Track[] = [{ id: 'titles' }, { id: 'video' }, { id: 'audio' }];

const trackNames: Record<string, string> = { titles: 'Titles', video: 'Video', audio: 'Audio' };

// Every time is a frame.
const items: Item[] = [
  { id: 'opening', trackId: 'video', start: 0, duration: 90, label: 'Opening' },
  { id: 'interview', trackId: 'video', start: 90, duration: 240, label: 'Interview' },
  { id: 'b-roll', trackId: 'video', start: 330, duration: 150, label: 'B-roll' },
  { id: 'closing', trackId: 'video', start: 480, duration: 120, label: 'Closing' },
  { id: 'name', trackId: 'titles', start: 105, duration: 75, label: 'Name', type: 'title' },
  { id: 'credits', trackId: 'titles', start: 510, duration: 90, label: 'Credits', type: 'title' },
  { id: 'music', trackId: 'audio', start: 0, duration: 600, label: 'Music', type: 'audio' },
];

/** A clip with a handle at each edge that a drag resizes it with. */
function Clip({ item, className }: { item: Item; className?: string }): ReactNode {
  return (
    <Timeline.Item className={className}>
      <Timeline.ResizeHandle edge="start" />
      {item.label}
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

function Title({ item }: { item: Item }): ReactNode {
  return <Clip item={item} className="title" />;
}

function AudioClip({ item }: { item: Item }): ReactNode {
  return <Clip item={item} className="audio" />;
}

const itemComponents = { default: Clip, title: Title, audio: AudioClip };

/** Titles and audio stay on their own Tracks. */
const itemTypes = { title: { options: { trackChangeable: false } }, audio: { options: { trackChangeable: false } } };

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
];

/** Made once for the page: a new Plugin object would be a new history, with an empty stack. */
const undo = historyPlugin();

type Tool = 'select' | 'razor';

/** The tool of the page, which the razor reads when a press or a key comes, and the toolbar shows. */
const tool = {
  current: 'select' as Tool,
  listeners: new Set<() => void>(),
  set(next: Tool): void {
    tool.current = next;
    for (const listener of tool.listeners) {
      listener();
    }
  },
  subscribe(listener: () => void): () => void {
    tool.listeners.add(listener);
    return () => tool.listeners.delete(listener);
  },
};

/** The Commands of the tool Plugin of the page. */
interface ToolCommands {
  pickTool: { tool: Tool };
}

/** On while the razor is the tool: its Escape goes back to select. Not exclusive, so every other key still works. */
const razorMode: KeyMode = { active: () => tool.current === 'razor' };

/** C picks the razor and V the select tool, as in many editors. Escape picks select again while the razor is on. */
const toolBindings: readonly Binding<ToolCommands>[] = [
  { key: 'c', command: 'pickTool', args: { tool: 'razor' } },
  { key: 'v', command: 'pickTool', args: { tool: 'select' } },
  { key: 'Escape', command: 'pickTool', args: { tool: 'select' }, when: razorMode },
];

/**
 * The tools of the app, as a Plugin of its own, with a Command and keys to pick one. With the razor, a click on a clip
 * cuts it at the frame under the pointer, through the split Command of the editing Plugin and so through the
 * Constraints, which round it to a frame, and a drag on a clip does nothing. Listed after the Plugins of
 * `editorPreset`, so its presses and keys come first. With the select tool it takes nothing, and they select and drag
 * as before.
 */
const tools: Plugin<Item, ToolCommands, Pick<SelectionCommands, 'select'> & Pick<EditingCommands, 'split'>> = {
  name: 'tools',
  commands: {
    pickTool: {
      run(_, { tool: next }) {
        if (tool.current === next) {
          return false;
        }
        tool.set(next);
        return true;
      },
    },
  },
  bindings: toolBindings,
  pointerHandlers: [
    {
      click({ target, time }, { timeline }) {
        if (tool.current !== 'razor' || (target.kind !== 'item' && target.kind !== 'itemEdge')) {
          return false;
        }
        timeline.commands.select?.({ ids: [target.id] });
        timeline.commands.split?.({ at: time });
        return true;
      },
      drag: ({ target }) =>
        tool.current === 'razor' && (target.kind === 'item' || target.kind === 'itemEdge')
          ? { move: () => undefined, end: () => undefined, cancel: () => undefined }
          : null,
    },
  ],
};

const plugins = [...editorPreset({ editing: editingPlugin({ constraints }) }), undo, tools];
// The same Plugin objects without the snapping Plugin, for the snap switch.
const withoutSnapping = plugins.filter(plugin => plugin.name !== 'snapping');

/** The Timeline of the page, with the Commands of its Plugins, for the components below its Provider. */
type EditorTimeline = TimelineInstance<Item, CommandsOf<typeof plugins>>;

function Transport({
  snap,
  onSnapChange,
  onFit,
}: {
  snap: boolean;
  onSnapChange: (snap: boolean) => void;
  onFit: () => void;
}): ReactNode {
  const timeline = useTimeline<EditorTimeline>();
  const { canUndo, canRedo } = useValue(undo.state);
  const [overwriting, setOverwriting] = useState(false);
  // A clip that is dropped on others cuts them, as the overwrite of an editor does.
  useEffect(() => (overwriting ? timeline.use(overwritePlugin()) : undefined), [timeline, overwriting]);
  const playing = usePlaying();
  const { ids } = useSelection();
  const current = useSyncExternalStore(tool.subscribe, () => tool.current);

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
      <button type="button" onClick={onFit}>
        Fit
      </button>
      <label>
        <input type="checkbox" checked={snap} onChange={event => onSnapChange(event.target.checked)} />
        Snap
      </label>
      <label>
        <input type="checkbox" checked={overwriting} onChange={event => setOverwriting(event.target.checked)} />
        Overwrite
      </label>
      {(['select', 'razor'] as const).map(name => (
        <label key={name}>
          <input
            type="radio"
            name="tool"
            checked={current === name}
            onChange={() => timeline.commands.pickTool({ tool: name })}
          />
          {name === 'select' ? 'Select' : 'Razor'}
        </label>
      ))}
    </div>
  );
}

/** A cut of 20 seconds at 30 frames per second. Times are frames, and the Ruler and the time show timecode. */
export function VideoEditor(): ReactNode {
  const [snap, setSnap] = useState(true);
  const timeline = useCreateTimeline({
    timeModel: frames({ fps: FPS }),
    defaultItems: items,
    defaultTracks: tracks,
    itemTypes,
    plugins: snap ? plugins : withoutSnapping,
  });
  // 2 px per frame at first, and at most 40 px per frame.
  const view = useCreateView(timeline, { defaultViewport: { zoom: 2 }, minZoom: 0.2, maxZoom: 40 });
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
          'Drag the bar below the tracks to scroll, or press beside its thumb to jump there. Fit shows every clip.',
          'Undo with Cmd or Ctrl and Z, redo with Shift added.',
          'Pick Razor and click a clip: it is cut at the frame you clicked, and a drag moves nothing. Pick Select again.',
          'Press C for the razor and V for select, with the focus in the Timeline. Escape also goes back to select.',
        ]}
      />
      <Timeline.Provider timeline={timeline}>
        <Transport snap={snap} onSnapChange={setSnap} onFit={() => view.zoomToFit({ padding: 24 })} />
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
          <Timeline.Navigator />
        </Timeline.Root>
      </Timeline.Provider>
    </main>
  );
}
