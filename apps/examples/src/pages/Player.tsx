import {
  type AnyItem,
  type CommandsOf,
  Timeline,
  type TimelineInstance,
  useCreateTimeline,
  useCreateView,
  usePlaying,
  useTime,
  useTimeline,
  type View,
} from '@timelined/react';
import { playbackPlugin } from '@timelined/react/presets';
import { type ReactNode, useEffect } from 'react';

const chapters: AnyItem[] = [
  { id: 'welcome', start: 0, duration: 12_000, label: 'Welcome' },
  { id: 'setup', start: 12_000, duration: 25_000, label: 'Setup' },
  { id: 'first-steps', start: 37_000, duration: 41_000, label: 'First steps' },
  { id: 'questions', start: 78_000, duration: 30_000, label: 'Questions' },
  { id: 'goodbye', start: 108_000, duration: 9000, label: 'Goodbye' },
];

/** A button inside the Item jumps to the start of the chapter, and works with the keyboard. */
function Chapter({ item }: { item: AnyItem }): ReactNode {
  const timeline = useTimeline<PlayerTimeline>();
  return (
    <Timeline.Item className="chapter">
      <button type="button" onClick={() => timeline.commands.seek({ time: item.start })}>
        {item.label}
      </button>
    </Timeline.Item>
  );
}

const itemComponents = { default: Chapter };

/**
 * Keeps the playhead in view: when it is before the visible times or in their last tenth, the View pans so that
 * it is a tenth of the width from the left edge. It looks ten times a second, when the time of the state changes,
 * so a pan by hand that moves the playhead out of view is undone at the next look.
 */
function useFollowPlayhead(view: View): void {
  const time = useTime();
  useEffect(() => {
    const x = view.timeToPx(time);
    const width = view.state.width.get();
    if (width > 0 && (x < 0 || x > width * 0.9)) {
      view.panBy(x - width * 0.1);
    }
  }, [view, time]);
}

function Controls({ view }: { view: View }): ReactNode {
  const timeline = useTimeline<PlayerTimeline>();
  const playing = usePlaying();
  const time = useTime();
  useFollowPlayhead(view);
  // The chapters do not overlap, and the result is in time order, so at a boundary the last one is the chapter that starts.
  const chapter = timeline.queryRange(undefined, time, time).at(-1);
  return (
    <div className="toolbar">
      <button type="button" onClick={() => timeline.commands.togglePlay()}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <Timeline.Time />
      <span>Chapter: {chapter?.label ?? 'none'}</span>
    </div>
  );
}

// Nothing edits a player: only playing, seeking and the keys for them.
const plugins = [playbackPlugin()];

/** The Timeline of the page, with the Commands of its Plugins, for the components below its Provider. */
type PlayerTimeline = TimelineInstance<AnyItem, CommandsOf<typeof plugins>>;

/** A Timeline that nothing edits: chapters to jump to, and a playhead that the View follows. */
export function Player(): ReactNode {
  const timeline = useCreateTimeline({ defaultItems: chapters, plugins });
  const view = useCreateView(timeline, { defaultViewport: { zoom: 0.02 }, minZoom: 0.002, maxZoom: 0.5 });
  return (
    <main>
      <h1>Player</h1>
      <p>
        Chapters of a recording of two minutes. Click a chapter or the ruler to jump there. While it plays, the view
        moves on when the playhead comes close to the right edge.
      </p>
      <Timeline.Provider timeline={timeline}>
        <Controls view={view} />
        <Timeline.Root className="timeline" view={view} itemComponents={itemComponents} keyTarget={document}>
          <Timeline.Ruler />
          <Timeline.Tracks />
          <Timeline.Playhead />
        </Timeline.Root>
      </Timeline.Provider>
    </main>
  );
}
