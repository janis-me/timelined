import {
  type Item,
  Timeline,
  type TimelineInstance,
  type Track,
  type TransactionWriter,
  useCreateTimeline,
  useCreateView,
  useItem,
  usePlaying,
  usePreviewItem,
  useSelection,
  useTicks,
  useTime,
  useTimeline,
  useView,
  useViewport,
  type View,
} from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import { type CSSProperties, createContext, type ReactNode, use, useState } from 'react';
import { clipRenders } from './counts';
import { partElements } from './part-elements';

/** Shows the ids of the Selection as text. */
function SelectedIds(): ReactNode {
  return <output>{useSelection().ids.join(',')}</output>;
}

/** Tracks with a header that holds the id of the Track and a button, and a lane of 40 px height. */
function TracksWithHeaders(): ReactNode {
  return (
    <Timeline.Tracks>
      {({ track }) => (
        <Timeline.Track>
          <Timeline.TrackHeader>
            {track?.id}
            <button type="button">Mute</button>
          </Timeline.TrackHeader>
          <Timeline.TrackLane style={{ height: 40 }} />
        </Timeline.Track>
      )}
    </Timeline.Tracks>
  );
}

const headerWidth = { '--tl-header-width': '100px' } as CSSProperties;

/** A button with the label "Change" that runs a Transaction. */
function ChangeButton({ write }: { write: (tx: TransactionWriter) => void }): ReactNode {
  const timeline = useTimeline();
  return (
    <button type="button" onClick={() => timeline.transact(write)}>
      Change
    </button>
  );
}

/** A Timeline with the Selection shown above it. `selected` selects `a`. `write` adds a button that runs it as a Transaction. */
export function Editor({
  items,
  tracks,
  selected,
  write,
}: {
  items: Item[];
  tracks?: Track[];
  selected?: boolean;
  write?: (tx: TransactionWriter) => void;
}): ReactNode {
  // Made once: a new list in each render would be new Plugins, whose setups run again.
  const [plugins] = useState(() => editorPreset());
  return (
    <Timeline.Provider
      defaultItems={items}
      defaultTracks={tracks ?? []}
      defaultSelection={{ kind: 'item', ids: selected ? ['a'] : [] }}
      plugins={plugins}
    >
      <SelectedIds />
      {write ? <ChangeButton write={write} /> : null}
      <Timeline.Root style={headerWidth}>
        <TracksWithHeaders />
      </Timeline.Root>
    </Timeline.Provider>
  );
}

/**
 * A Timeline whose Items are controlled. The owner passes a change back when `accept` is set.
 * The button "Release" renders the Provider without its `items` and `onItemsChange` props.
 */
export function ControlledEditor({
  items: initialItems,
  accept,
  write,
}: {
  items: Item[];
  accept: boolean;
  write: (tx: TransactionWriter) => void;
}): ReactNode {
  const [items, setItems] = useState(initialItems);
  const [controlled, setControlled] = useState(true);
  const control = controlled ? { items, onItemsChange: accept ? setItems : () => undefined } : {};
  return (
    <Timeline.Provider {...control}>
      <button type="button" onClick={() => setControlled(false)}>
        Release
      </button>
      <ChangeButton write={write} />
      <Timeline.Root>
        <TracksWithHeaders />
      </Timeline.Root>
    </Timeline.Provider>
  );
}

/** A Provider that gets its Timeline through the `timeline` prop, with the Item `a` selected. */
export function ProviderWithOwnTimeline({ items }: { items: Item[] }): ReactNode {
  const timeline = useCreateTimeline({ defaultItems: items, defaultSelection: { kind: 'item', ids: ['a'] } });
  return (
    <Timeline.Provider timeline={timeline}>
      <SelectedIds />
    </Timeline.Provider>
  );
}

/** A Root that gets its Timeline through the `timeline` prop, with the Item `a` selected. */
export function RootWithOwnTimeline({ items }: { items: Item[] }): ReactNode {
  const timeline: TimelineInstance = useCreateTimeline({
    defaultItems: items,
    defaultSelection: { kind: 'item', ids: ['a'] },
  });
  return (
    <Timeline.Root timeline={timeline}>
      <Timeline.Tracks />
    </Timeline.Root>
  );
}

/** An Item component for the type `clip`. */
export function Clip({ item }: { item: Item }): ReactNode {
  return <Timeline.Item className="clip">clip {item.id}</Timeline.Item>;
}

/** For inside a Root: shows the zoom of its View, and the button "Zoom in" doubles it. */
export function ZoomControl(): ReactNode {
  const view = useView();
  const { zoom } = useViewport();
  return (
    <>
      <output>{zoom}</output>
      <button type="button" onClick={() => view.zoomBy(2)}>
        Zoom in
      </button>
    </>
  );
}

/**
 * A Root with a Ruler that gets its View through the `view` prop. Outside the Root, "Zoom in" doubles the zoom,
 * "Pan" pans by 50 px and the output shows the zoom.
 */
export function RootWithOwnView({ items }: { items: Item[] }): ReactNode {
  const timeline = useCreateTimeline({ defaultItems: items });
  const view = useCreateView(timeline, { defaultViewport: { zoom: 0.05 } });
  const { zoom } = useViewport(view);
  return (
    <>
      <output>{zoom}</output>
      <button type="button" onClick={() => view.zoomBy(2)}>
        Zoom in
      </button>
      <button type="button" onClick={() => view.panBy(50)}>
        Pan
      </button>
      <Timeline.Root view={view}>
        <Timeline.Ruler />
        <Timeline.Tracks />
      </Timeline.Root>
    </>
  );
}

/**
 * A Root of 400 px at 0.1 px per ms, without overscan, that gets its View through the `view` prop. Outside the Root,
 * the output shows the number of ticks of that View.
 */
export function TickCountOutsideRoot(): ReactNode {
  const timeline = useCreateTimeline();
  const view = useCreateView(timeline, { defaultViewport: { zoom: 0.1 }, overscan: 0 });
  const ticks = useTicks(view);
  return (
    <>
      <output>{ticks.length}</output>
      <Timeline.Root view={view} style={{ width: 400 }}>
        <Timeline.Ruler />
        <Timeline.Tracks />
      </Timeline.Root>
    </>
  );
}

/** A Root whose Viewport is controlled, with a zoom of 0.5. The owner passes a change back when `accept` is set. */
export function ControlledViewportRoot({ accept }: { accept: boolean }): ReactNode {
  const [viewport, setViewport] = useState({ start: 0, zoom: 0.5 });
  return (
    <Timeline.Root viewport={viewport} onViewportChange={accept ? setViewport : () => undefined}>
      <ZoomControl />
    </Timeline.Root>
  );
}

/** A Root with the zoom shown. The button "Limit" renders it again with a maximum zoom of 0.75. */
export function RootWithLaterLimit(): ReactNode {
  const [maxZoom, setMaxZoom] = useState<number>();
  return (
    <>
      <button type="button" onClick={() => setMaxZoom(0.75)}>
        Limit
      </button>
      <Timeline.Root defaultViewport={{ zoom: 0.5 }} maxZoom={maxZoom}>
        <ZoomControl />
      </Timeline.Root>
    </>
  );
}

/** A Root that gets a View through its `view` prop. The button "Swap" renders it again with another View. */
export function RootWithSwappedView(): ReactNode {
  const timeline = useCreateTimeline();
  const first = useCreateView(timeline);
  const second = useCreateView(timeline);
  const [swapped, setSwapped] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setSwapped(true)}>
        Swap
      </button>
      <Timeline.Root view={swapped ? second : first} />
    </>
  );
}

/** A Root of 400 px at 0.1 px per ms, with a Ruler, a Playhead and buttons that use the Commands. */
export function Player({ style, keyTarget }: { style?: CSSProperties; keyTarget?: Document }): ReactNode {
  const [plugins] = useState(() => editorPreset());
  const timeline = useCreateTimeline({ plugins });
  return (
    <Timeline.Provider timeline={timeline}>
      <button type="button" onClick={() => timeline.commands.seek({ time: 1500 })}>
        Seek
      </button>
      <button type="button" onClick={() => timeline.commands.togglePlay()}>
        Toggle
      </button>
      <Readout />
      <Timeline.Root defaultViewport={{ zoom: 0.1 }} style={{ width: 400, ...style }} keyTarget={keyTarget}>
        <Timeline.Ruler style={{ height: 20 }} />
        <Timeline.Tracks />
        <Timeline.Playhead />
      </Timeline.Root>
    </Timeline.Provider>
  );
}

function Readout(): ReactNode {
  return (
    <output>
      {useTime()} {usePlaying() ? 'playing' : 'paused'} <Timeline.Time />
    </output>
  );
}

/** A Timeline from `useCreateTimeline` whose Items are controlled. The owner passes a change back. */
export function ControlledHookEditor({
  items: initialItems,
  write,
}: {
  items: Item[];
  write: (tx: TransactionWriter) => void;
}): ReactNode {
  const [items, setItems] = useState(initialItems);
  const timeline = useCreateTimeline({ items, onItemsChange: setItems });
  return (
    <Timeline.Provider timeline={timeline}>
      <ChangeButton write={write} />
      <Timeline.Root>
        <Timeline.Tracks />
      </Timeline.Root>
    </Timeline.Provider>
  );
}

/** A Root with a View from `useCreateView`. The button "Limit" renders again with a maximum zoom of 0.75 for that View. */
export function OwnViewWithLaterLimit(): ReactNode {
  const [maxZoom, setMaxZoom] = useState<number>();
  const timeline = useCreateTimeline();
  const view = useCreateView(timeline, { defaultViewport: { zoom: 0.5 }, maxZoom });
  return (
    <>
      <button type="button" onClick={() => setMaxZoom(0.75)}>
        Limit
      </button>
      <Timeline.Root view={view}>
        <ZoomControl />
      </Timeline.Root>
    </>
  );
}

function ClipWithHandles({ item }: { item: Item }): ReactNode {
  return (
    <Timeline.Item>
      <Timeline.ResizeHandle edge="start" />
      {item.id}
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

/**
 * One Track with a lane of 400 by 40 px, and Items whose component has a handle at each edge. `snapGuide` adds one.
 * With `timeline`, it shows that Timeline, and `items` are not read.
 */
export function Clips({
  items,
  snapGuide,
  timeline,
}: {
  items: Item[];
  snapGuide?: boolean;
  timeline?: TimelineInstance;
}): ReactNode {
  const [plugins] = useState(() => editorPreset());
  const provided = timeline ? { timeline } : { defaultItems: items, plugins };
  return (
    <Timeline.Provider {...provided}>
      <Timeline.Root style={{ width: 400 }} itemComponents={{ default: ClipWithHandles }}>
        <Timeline.Tracks>
          {() => (
            <Timeline.Track>
              <Timeline.TrackLane style={{ height: 40 }} />
            </Timeline.Track>
          )}
        </Timeline.Tracks>
        {snapGuide ? <Timeline.SnapGuide /> : null}
      </Timeline.Root>
    </Timeline.Provider>
  );
}

/** Gives the View of the Root above to the test. */
export function ExposeView({ onView }: { onView: (view: View) => void }): ReactNode {
  onView(useView());
  return null;
}

/** Renders `children` with a value that the test can change later, through the setter that `onSet` gets. */
export function WithState<T>({
  initial,
  onSet,
  children,
}: {
  initial: T;
  onSet: (set: (value: T) => void) => void;
  children: (value: T) => ReactNode;
}): ReactNode {
  const [value, set] = useState(initial);
  onSet(set);
  return children(value);
}

/** An Item component that notes each of its renders in `clipRenders`. */
export function CountedClip({ item }: { item: Item }): ReactNode {
  clipRenders.push(item.id);
  return <Timeline.Item>{item.id}</Timeline.Item>;
}

/** Gives what `useItem` returns for each id, on each render. */
export function ItemProbe({ ids, onItems }: { ids: string[]; onItems: (items: unknown[]) => void }): null {
  onItems(ids.map(useItem));
  return null;
}

/** A Root whose `timeline` prop changes to another Timeline on a click of Swap. */
export function RootWithSwappedTimeline(): ReactNode {
  const first = useCreateTimeline();
  const second = useCreateTimeline();
  const [swapped, setSwapped] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setSwapped(true)}>
        Swap
      </button>
      <Timeline.Root timeline={swapped ? second : first} />
    </>
  );
}

/** Shows the start of an Item as the Preview has it. */
export function PreviewStart({ itemId }: { itemId: string }): ReactNode {
  return <output>{usePreviewItem(itemId)?.start}</output>;
}

const keep =
  (part: string) =>
  (element: Element | null): void => {
    partElements.set(part, element);
  };

function ClipWithRefs(): ReactNode {
  return (
    <Timeline.Item ref={keep('item')}>
      <Timeline.ResizeHandle edge="end" ref={keep('resize-handle')} />
    </Timeline.Item>
  );
}

/** Every Part that has an element, each with a callback ref that writes to `partElements`. */
export function AllParts(): ReactNode {
  return (
    <Timeline.Provider defaultItems={[{ id: 'a', start: 0, duration: 1000 }]}>
      <Timeline.Root ref={keep('root')} itemComponents={{ default: ClipWithRefs }}>
        <Timeline.Ruler ref={keep('ruler')}>
          {tick => (tick.time === 0 ? <Timeline.Tick ref={keep('tick')} /> : <Timeline.Tick />)}
        </Timeline.Ruler>
        <Timeline.Tracks ref={keep('tracks')}>
          {() => (
            <Timeline.Track ref={keep('track')}>
              <Timeline.TrackHeader ref={keep('track-header')} />
              <Timeline.TrackLane ref={keep('track-lane')} />
            </Timeline.Track>
          )}
        </Timeline.Tracks>
        <Timeline.Playhead ref={keep('playhead')} />
        <Timeline.SnapGuide ref={keep('snap-guide')} />
        <Timeline.Time ref={keep('time')} />
      </Timeline.Root>
    </Timeline.Provider>
  );
}

/** A Ruler whose own setup and ref both come from props, to change them in one render. */
export function SeekOnDragRuler({
  seekOnDrag,
  rulerRef,
}: {
  seekOnDrag: boolean;
  rulerRef: (element: HTMLDivElement | null) => void;
}): ReactNode {
  return (
    <Timeline.Root>
      <Timeline.Ruler seekOnDrag={seekOnDrag} ref={rulerRef} />
    </Timeline.Root>
  );
}

/** Shows the number of Items of the Timeline above, which it gets from `useTimeline`. */
export function ItemCount(): ReactNode {
  return <output>{useTimeline().state.items.get().size}</output>;
}

type HandleRef = (element: HTMLDivElement | null) => void;

const HandleRefs = createContext<{ first: HandleRef; second: HandleRef } | null>(null);

function ClipWithLabelledHandleRef({ item }: { item: Item }): ReactNode {
  const refs = use(HandleRefs);
  return (
    <Timeline.Item>
      <Timeline.ResizeHandle edge="end" ref={item.label === 'second' ? refs?.second : refs?.first} />
    </Timeline.Item>
  );
}

/**
 * A Root of `timeline` with one Track, whose Items have a handle at the end. The ref of the handle is `second` while
 * the label of the Item is "second", and `first` before.
 */
export function HandleRefByLabel({
  timeline,
  first,
  second,
}: {
  timeline: TimelineInstance;
  first: HandleRef;
  second: HandleRef;
}): ReactNode {
  return (
    <HandleRefs value={{ first, second }}>
      <Timeline.Root timeline={timeline} itemComponents={{ default: ClipWithLabelledHandleRef }}>
        <Timeline.Tracks />
      </Timeline.Root>
    </HandleRefs>
  );
}
