import {
  type CommandsOf,
  type Item,
  Timeline,
  type TimelineInstance,
  useItem,
  useItems,
  usePreviewItem,
  useTimeline,
} from '@timelined/react';
import type { EditorPreset } from '@timelined/react/presets';
import type { ReactNode } from 'react';
import { expectTypeOf } from 'vitest';

/** An Item of an app, with a field of its own. */
export interface ClipItem extends Item {
  source: string;
}

/** The Timeline of an app with Clip Items and the Plugins of `editorPreset()`. */
export type ClipTimeline = TimelineInstance<ClipItem, CommandsOf<EditorPreset>>;

/** Gives the Timeline of the Provider above, named as a ClipTimeline. */
export function ClipTimelineProbe({ onTimeline }: { onTimeline: (timeline: ClipTimeline) => void }): null {
  const timeline = useTimeline<ClipTimeline>();
  expectTypeOf(timeline).toEqualTypeOf<ClipTimeline>();
  expectTypeOf(timeline.commands.select).toEqualTypeOf<(args: { ids: readonly string[] }) => boolean>();
  onTimeline(timeline);
  return null;
}

/** Gives the Timeline of the Provider above, without a type named. */
export function TimelineProbe({ onTimeline }: { onTimeline: (timeline: TimelineInstance) => void }): null {
  const timeline = useTimeline();
  expectTypeOf(timeline).toEqualTypeOf<TimelineInstance>();
  onTimeline(timeline);
  return null;
}

/** Gives the Item `a` as `useItem`, `usePreviewItem` and `useItems` have it, named as a ClipItem. */
export function ClipItemProbe({ onItems }: { onItems: (items: (ClipItem | undefined)[]) => void }): null {
  const item = useItem<ClipItem>('a');
  const preview = usePreviewItem<ClipItem>('a');
  const items = useItems<ClipItem>();
  expectTypeOf(item).toEqualTypeOf<ClipItem | undefined>();
  expectTypeOf(preview).toEqualTypeOf<ClipItem | undefined>();
  expectTypeOf(items).toEqualTypeOf<ReadonlyMap<string, ClipItem>>();
  onItems([item, preview, items.get('a')]);
  return null;
}

/** Gives the Item `a` as `useItem` has it without an Item type named. */
export function AnyItemProbe({ onItem }: { onItem: (item: Item | undefined) => void }): null {
  const item = useItem('a');
  expectTypeOf(item).toEqualTypeOf<Item | undefined>();
  onItem(item);
  return null;
}

/** An Item component that reads a field of the Item type of the app, typed with it and not with `Item`. */
export function ClipSource({ item }: { item: ClipItem }): ReactNode {
  return <Timeline.Item>{item.source}</Timeline.Item>;
}
