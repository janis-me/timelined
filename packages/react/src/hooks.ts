import {
  type AnyItem,
  createTimeline,
  type Readable,
  type Selection,
  type TimelineInstance,
  type TimelineOptions,
  type View,
  type Viewport,
} from '@timelined/core';
import { use, useCallback, useState, useSyncExternalStore } from 'react';
import { TimelineContext, ViewContext } from './context';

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

export function useView(): View {
  const context = use(ViewContext);
  if (!context) {
    throw new Error('useView needs a <Timeline.Root> above it.');
  }
  return context.view;
}

export function useViewport(): Viewport {
  return useValue(useView().state.viewport);
}
