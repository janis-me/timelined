import {
  type AnyItem,
  Timeline,
  useCreateTimeline,
  useCreateView,
  usePlaying,
  useTime,
  useTimeline,
  type View,
} from '@timelined/react';
import { type ReactNode, useEffect } from 'react';

const chapters: AnyItem[] = [
  { id: 'welcome', start: 0, duration: 12_000, label: 'Welcome' },
  { id: 'setup', start: 12_000, duration: 25_000, label: 'Setup' },
  { id: 'first-steps', start: 37_000, duration: 41_000, label: 'First steps' },
  { id: 'questions', start: 78_000, duration: 30_000, label: 'Questions' },
  { id: 'goodbye', start: 108_000, duration: 9000, label: 'Goodbye' },
];

/** A click on a chapter jumps to its start. */
function Chapter({ item }: { item: AnyItem }): ReactNode {
  const timeline = useTimeline();
  return (
    <Timeline.Item className="chapter" onClick={() => timeline.commands.seek({ time: item.start })}>
      {item.label}
    </Timeline.Item>
  );
}

const itemComponents = { default: Chapter };

/** Keeps the playhead in view: when it leaves the visible times, the View pans so that it is near the left edge. */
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
  const timeline = useTimeline();
  const playing = usePlaying();
  const time = useTime();
  useFollowPlayhead(view);
  const [chapter] = timeline.queryRange(undefined, time, time).slice(-1);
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

/** A Timeline that nothing edits: chapters to jump to, and a playhead that the View follows. */
export function Player(): ReactNode {
  const timeline = useCreateTimeline({ defaultItems: chapters });
  const view = useCreateView(timeline, { defaultViewport: { zoom: 0.02 }, minZoom: 0.002, maxZoom: 0.5 });
  return (
    <main>
      <h1>Player</h1>
      <p>
        Chapters of a recording of two minutes. Click a chapter or the ruler to jump there. While it plays, the view
        moves on when the playhead reaches the right edge.
      </p>
      <Timeline.Provider timeline={timeline}>
        <Controls view={view} />
        <Timeline.Root className="timeline" view={view} itemComponents={itemComponents}>
          <Timeline.Ruler />
          <Timeline.Tracks />
          <Timeline.Playhead />
        </Timeline.Root>
      </Timeline.Provider>
    </main>
  );
}
