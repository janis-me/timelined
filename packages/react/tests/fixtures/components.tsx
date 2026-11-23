import {
  type AnyItem,
  type AnyTrack,
  Timeline,
  type TimelineInstance,
  type TransactionWriter,
  useCreateTimeline,
  useSelection,
  useTimeline,
  useView,
  useViewport,
} from '@timelined/react';
import { type CSSProperties, type ReactNode, useState } from 'react';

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
  items: AnyItem[];
  tracks?: AnyTrack[];
  selected?: boolean;
  write?: (tx: TransactionWriter) => void;
}): ReactNode {
  return (
    <Timeline.Provider
      defaultItems={items}
      defaultTracks={tracks ?? []}
      defaultSelection={{ kind: 'item', ids: selected ? ['a'] : [] }}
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
  items: AnyItem[];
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
export function ProviderWithOwnTimeline({ items }: { items: AnyItem[] }): ReactNode {
  const timeline = useCreateTimeline({ defaultItems: items, defaultSelection: { kind: 'item', ids: ['a'] } });
  return (
    <Timeline.Provider timeline={timeline}>
      <SelectedIds />
    </Timeline.Provider>
  );
}

/** A Root that gets its Timeline through the `timeline` prop, with the Item `a` selected. */
export function RootWithOwnTimeline({ items }: { items: AnyItem[] }): ReactNode {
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
export function Clip({ item }: { item: AnyItem }): ReactNode {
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
