import { type AnyItem, Timeline, type TimelineInstance, useCreateTimeline, useSelection } from '@timelined/react';
import type { ReactNode } from 'react';

/** Shows the ids of the Selection as text. */
export function SelectedIds(): ReactNode {
  return <output>{useSelection().ids.join(',')}</output>;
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
export function EditorWithOwnTimeline({ items }: { items: AnyItem[] }): ReactNode {
  const timeline: TimelineInstance = useCreateTimeline({
    defaultItems: items,
    defaultSelection: { kind: 'item', ids: ['a'] },
  });
  return (
    <Timeline.Root timeline={timeline}>
      <Timeline.TrackLane />
    </Timeline.Root>
  );
}
