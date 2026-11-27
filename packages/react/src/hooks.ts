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
import { use, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { TimelineContext, ViewContext } from './context';

export function useValue<T>(readable: Readable<T>): T {
  const subscribe = useCallback((onChange: () => void) => readable.subscribe(onChange), [readable]);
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

/**
 * Sets the options of every render after it, so the target has the controlled values and callbacks of that render.
 * An option that is gone is set to undefined, because `setOptions` keeps what it is not given.
 */
export function useSetOptions<TOptions extends object>(
  target: { setOptions(options: TOptions): void } | null,
  options: TOptions,
): void {
  const previous = useRef<object>({});
  useLayoutEffect(() => {
    const dropped = Object.keys(previous.current).filter(key => !(key in options));
    target?.setOptions({ ...Object.fromEntries(dropped.map(key => [key, undefined])), ...options });
    previous.current = options;
  });
}

/** A Timeline that lives as long as the component. It gets the options of every render. */
export function useCreateTimeline<TItem extends AnyItem = AnyItem>(
  options: TimelineOptions<TItem> = {},
): TimelineInstance<TItem> {
  const [timeline] = useState(() => createTimeline(options));
  useSetOptions(timeline, options);
  useEffect(() => timeline.mount(), [timeline]);
  return timeline;
}

/**
 * A View that lives as long as the component, for `Timeline.Root` and for components outside it.
 * It gets the options of every render. The Timeline is read once.
 */
export function useCreateView(timeline: TimelineInstance, options: ViewOptions = {}): View {
  const [view] = useState(() => createView(timeline, options));
  useSetOptions(view, options);
  return view;
}

export function useItems(): ReadonlyMap<string, AnyItem> {
  return useValue(useTimeline().state.items);
}

/**
 * The Item with an id, or `undefined` when there is none. A component that uses it renders again only when that Item
 * changes, as a Transaction keeps the objects of the Items it does not change.
 */
export function useItem(id: string): AnyItem | undefined {
  return useItemOf(useTimeline(), id);
}

/**
 * The Item with an id as the Preview of a Gesture has it, or else as it is, also when the Preview removes it
 * (`state.preview` says so). For content that follows a drag, such as a label with the duration or a waveform
 * of the part that shows: a component that uses it renders again in every frame in which the Preview changes its
 * Item. The DOM package places the Item without it.
 */
export function usePreviewItem(id: string): AnyItem | undefined {
  const timeline = useTimeline();
  const subscribe = useCallback(
    (onChange: () => void) => {
      const stops = [timeline.state.items.subscribe(onChange), timeline.state.preview.subscribe(onChange)];
      return () => {
        for (const stop of stops) {
          stop();
        }
      };
    },
    [timeline],
  );
  const get = () => timeline.state.preview.get()?.items.get(id) ?? timeline.state.items.get().get(id);
  return useSyncExternalStore(subscribe, get, get);
}

/** `useItem` for a given Timeline. An Item that only the Preview has, such as a part that a hook adds, is found too. */
export function useItemOf<TItem extends AnyItem>(timeline: TimelineInstance<TItem>, id: string): TItem | undefined {
  const subscribe = useCallback((onChange: () => void) => timeline.state.items.subscribe(onChange), [timeline]);
  // The Preview is read and not subscribed to: an Item that only it has comes in a new list of ids, which renders it.
  const get = () => timeline.state.items.get().get(id) ?? timeline.state.preview.get()?.items.get(id);
  return useSyncExternalStore(subscribe, get, get);
}

export function useSelection(): Selection {
  return useValue(useTimeline().state.selection);
}

/** The View that a hook reads: the one it was given, or else the one of the Root above. */
function useViewOr(given: View | undefined, hook: string): View {
  const context = use(ViewContext);
  const view = given ?? context?.view;
  if (!view) {
    throw new Error(`${hook} needs a <Timeline.Root> above it.`);
  }
  return view;
}

export function useView(): View {
  return useViewOr(undefined, 'useView');
}

/** The Viewport of the Root above, or of `view` for a component outside the Root. */
export function useViewport(view?: View): Viewport {
  return useValue(useViewOr(view, 'useViewport').state.viewport);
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
