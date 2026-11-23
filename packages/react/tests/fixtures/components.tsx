import {
  type AnyItem,
  type AnyTrack,
  Timeline,
  type TimelineInstance,
  useCreateTimeline,
  useSelection,
} from '@timelined/react';
import type { CSSProperties, ReactNode } from 'react';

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

/** A Timeline with the Selection shown above it. `a` is selected when `selected` is set. */
export function Editor({
  items,
  tracks,
  selected,
}: {
  items: AnyItem[];
  tracks?: AnyTrack[];
  selected?: boolean;
}): ReactNode {
  return (
    <Timeline.Provider
      defaultItems={items}
      defaultTracks={tracks ?? []}
      defaultSelection={{ kind: 'item', ids: selected ? ['a'] : [] }}
    >
      <SelectedIds />
      <Timeline.Root style={headerWidth}>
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
