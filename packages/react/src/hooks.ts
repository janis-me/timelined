import {
  type AnyItem,
  createTimeline,
  createView,
  type Readable,
  type Selection,
  type Tick,
  type TimelineInstance,
  type TimelineOptions,
  type View,
  type ViewOptions,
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

/** A View that lives as long as the component, for `Timeline.Root` and for components outside it. The Timeline and the options are read once. */
export function useCreateView(timeline: TimelineInstance, options?: ViewOptions): View {
  const [view] = useState(() => createView(timeline, options));
  return view;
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

export function useTicks(): readonly Tick[] {
  return useValue(useView().state.ticks);
}

/** The current time, updated ten times a second while playing. `useTimeline().now()` is exact. */
export function useTime(): number {
  return useValue(useTimeline().state.time);
}

export function usePlaying(): boolean {
  return useValue(useTimeline().state.playing);
}
