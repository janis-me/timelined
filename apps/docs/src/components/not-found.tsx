import { Link } from '@tanstack/react-router';
import { type Item, Timeline, type Track, useTimeline, useValue, useView } from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import { useSearchContext } from 'fumadocs-ui/contexts/search';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { useEffect, useState } from 'react';
import { createDemoClock, type DemoClock } from '../lib/demo-clock';
import { homeOptions } from '../lib/layout.shared';
import { site } from '../lib/site';
import { useAutoplay } from '../lib/use-autoplay';

/** "404" in blocks, a row for each Track. A run of `#` is one Item, a column is half a second. */
const glyphs = ['#.#.###.#.#', '#.#.#.#.#.#', '###.#.#.###', '..#.#.#...#', '..#.###...#'];

const column = 500;

/** The "404" starts a column after 0 and the View ends a column after it: the same room on both sides. */
const offset = column;

/** The times that show, and that the Clock loops over, in ms. */
const shown = { start: 0, end: offset + Math.max(...glyphs.map(glyph => glyph.length)) * column + column };

const tracks: Track[] = glyphs.map((_, row) => ({ id: `row-${row}` }));

const items: Item[] = glyphs.flatMap((glyph, row) =>
  [...glyph.matchAll(/#+/g)].map(run => ({
    id: `row-${row}-${run.index}`,
    trackId: `row-${row}`,
    start: offset + run.index * column,
    duration: run[0].length * column,
  })),
);

// Made once, outside of a render: new Plugin objects would set up again.
const plugins = editorPreset();

/** A block of the "404": no label, a handle at each edge to trim it. */
function Block() {
  return (
    <Timeline.Item>
      <Timeline.ResizeHandle edge="start" />
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

const itemComponents = { default: Block };

/** Shows the times of `shown` when the width is measured or changes, and loops the Clock over them. */
function Setup({ clock }: { clock: DemoClock }) {
  const view = useView();
  const timeline = useTimeline();
  const width = useValue(view.state.width);
  useEffect(() => {
    if (width > 0) {
      view.setVisibleRange(shown.start, shown.end);
      const { toSeconds } = timeline.timeModel;
      clock.setLoop({ start: toSeconds(shown.start), end: toSeconds(shown.end) });
    }
  }, [clock, timeline, view, width]);
  return null;
}

/** The Timeline of the page: "404" in Items that can be dragged and trimmed, played in a loop. */
function NotFoundTimeline() {
  const [clock] = useState(() => createDemoClock());
  useAutoplay(clock);
  return (
    <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins} clock={clock}>
      <div className="w-full">
        <Timeline.Root className="timeline timeline-404" itemComponents={itemComponents}>
          <Setup clock={clock} />
          <Timeline.Ruler />
          <Timeline.Tracks />
          <Timeline.Playhead />
        </Timeline.Root>
      </div>
    </Timeline.Provider>
  );
}

/** The keys of the search, as the search field of the nav shows them, and a button that opens it. */
function SearchKeys() {
  const { hotKey, setOpenSearch } = useSearchContext();
  return (
    <button
      type="button"
      onClick={() => setOpenSearch(true)}
      className="inline-flex translate-y-[-1px] gap-0.5 align-middle text-xs text-fd-foreground"
      aria-label="Open the search"
    >
      {hotKey.map((key, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the keys are a fixed list, the same in every render.
        <kbd key={index} className="rounded-md border border-fd-border bg-fd-background px-1.5 py-0.5 font-sans">
          {key.display}
        </kbd>
      ))}
    </button>
  );
}

/**
 * The page for a URL that names no page, the default of the router: at a URL that matches no route, and at a docs page
 * that does not exist. `src/start.ts` makes `404.html` of it.
 */
export function NotFound() {
  return (
    <HomeLayout {...homeOptions()}>
      <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-4 py-24 text-center">
        <NotFoundTimeline />
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">This page fell off the timeline.</h1>
        <p className="text-fd-muted-foreground">
          You can use <SearchKeys /> to search, or reach out on{' '}
          <a href={`${site.repository}/issues`} className="font-medium text-fd-foreground underline underline-offset-4">
            GitHub
          </a>{' '}
          if you need help.
        </p>
        <Link to="/" className="rounded-lg border border-fd-border px-4 py-2 text-sm font-medium hover:bg-fd-accent">
          Back home
        </Link>
      </section>
    </HomeLayout>
  );
}
