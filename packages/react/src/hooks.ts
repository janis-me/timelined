import {
  type AnyItem,
  createTimeline,
  type Readable,
  type Selection,
  type TimelineInstance,
  type TimelineOptions,
} from '@timelined/core';
import { use, useCallback, useState, useSyncExternalStore } from 'react';
import { TimelineContext } from './context';

export function useValue<T>(readable: Readable<T>): T {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const subscription = readable.subscribe(onChange);
      return () => subscription.unsubscribe();
    },
    [readable],
  );
  return useSyncExternalStore(
    subscribe,
    () => readable.get(),
    () => readable.get(),
  );
}

export function useTimeline(): TimelineInstance {
  const timeline = use(TimelineContext);
  if (!timeline) {
    throw new Error('useTimeline needs a <Timeline.Provider> or a <Timeline.Root> above it.');
  }
  return timeline;
}

/** A Timeline that lives as long as the component. The options are read once. */
export function useCreateTimeline<TItem extends AnyItem = AnyItem>(
  options?: TimelineOptions<TItem>,
): TimelineInstance<TItem> {
  const [timeline] = useState(() => createTimeline(options));
  return timeline;
}

export function useItems(): ReadonlyMap<string, AnyItem> {
  return useValue(useTimeline().state.items);
}

export function useSelection(): Selection {
  return useValue(useTimeline().state.selection);
}
