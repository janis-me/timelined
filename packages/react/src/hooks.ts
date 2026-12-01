import {
  type AnyItem,
  type AnyPlugin,
  type BindableCommands,
  type CheckPlugins,
  type CommandsOf,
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

/** The current value of a reactive value of the core, such as `timeline.state.focus`. The component renders again when it changes. */
export function useValue<T>(readable: Readable<T>): T {
  const subscribe = useCallback((onChange: () => void) => readable.subscribe(onChange), [readable]);
  const get = (): T => readable.get();
  return useSyncExternalStore(subscribe, get, get);
}

/**
 * The Timeline of the Provider or the Root above. A context does not know the Item type and the Plugins of the
 * Timeline, so `TTimeline` is the claim of the caller and is not checked: name the type of the Timeline that the
 * component is below.
 *
 * @example
 * type AppTimeline = TimelineInstance<Clip, CommandsOf<typeof plugins>>;
 * const timeline = useTimeline<AppTimeline>();
 */
export function useTimeline<TTimeline extends TimelineInstance<AnyItem, object> = TimelineInstance>(): TTimeline {
  const timeline = use(TimelineContext);
  if (!timeline) {
    throw new Error('useTimeline must be called inside a <Timeline.Provider> or a <Timeline.Root>.');
  }
  // The cast: the caller names the type of the Timeline that it is below.
  return timeline as TTimeline;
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

/**
 * Mounts the Timeline while the component is on the page, so the setups of its Plugins run while one of its users is.
 * Every user mounts it: the setups are undone when the last one goes.
 */
export function useMount(timeline: TimelineInstance<AnyItem, object> | null): void {
  useEffect(() => timeline?.mount(), [timeline]);
}

/** A Timeline without Plugins that lives as long as the component. It gets the options of every render. */
export function useCreateTimeline<TItem extends AnyItem = AnyItem>(
  options?: TimelineOptions<TItem> & { plugins?: undefined },
): TimelineInstance<TItem>;
/**
 * A Timeline that lives as long as the component, with the Commands of its Plugins, as `createTimeline` makes it. It
 * gets the options of every render. Make the list of Plugins once, outside of a render: new Plugin objects are new
 * Plugins, which the Timeline sets up again.
 */
export function useCreateTimeline<
  TItem extends AnyItem = AnyItem,
  const TPlugins extends readonly AnyPlugin<TItem>[] = readonly AnyPlugin<TItem>[],
>(
  options: Omit<TimelineOptions<TItem, BindableCommands<TPlugins>>, 'plugins'> & {
    plugins?: TPlugins | undefined;
  } & CheckPlugins<TPlugins>,
): TimelineInstance<TItem, CommandsOf<TPlugins>>;
// biome-ignore lint/suspicious/noExplicitAny: the overloads type the result, and this signature takes both of them.
export function useCreateTimeline(options: object = {}): TimelineInstance<AnyItem, any> {
  // The cast: the overloads take the options, typed by the Plugins of their list.
  const timelineOptions = options as TimelineOptions;
  const [timeline] = useState(() => createTimeline(timelineOptions));
  useSetOptions(timeline, timelineOptions);
  useMount(timeline);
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

/**
 * Every Item of the Timeline above, by id. The component renders again on every change of the Items. `TItem` is the
 * claim of the caller, as in `useTimeline`.
 */
export function useItems<TItem extends AnyItem = AnyItem>(): ReadonlyMap<string, TItem> {
  return useValue(useTimeline<TimelineInstance<TItem>>().state.items);
}

/**
 * The Item with an id, or `undefined` when there is none. A component that uses it renders again only when that Item
 * changes, as a Transaction keeps the objects of the Items it does not change. `TItem` is the claim of the caller, as in
 * `useTimeline`.
 */
export function useItem<TItem extends AnyItem = AnyItem>(id: string): TItem | undefined {
  return useItemOf(useTimeline<TimelineInstance<TItem>>(), id);
}

/**
 * The Item with an id as the Preview of a Gesture has it, or else as it is, also when the Preview removes it
 * (`state.preview` says so). For content that follows a drag, such as a label with the duration or a waveform
 * of the part that shows: a component that uses it renders again in every frame in which the Preview changes its
 * Item. The DOM package places the Item without it. `TItem` is the claim of the caller, as in `useTimeline`.
 */
export function usePreviewItem<TItem extends AnyItem = AnyItem>(id: string): TItem | undefined {
  const timeline = useTimeline<TimelineInstance<TItem>>();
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

/** The Selection of the Timeline above. The component renders again when it changes. */
export function useSelection(): Selection {
  return useValue(useTimeline().state.selection);
}

/** The View that a hook reads: the one it was given, or else the one of the Root above. */
function useViewOr(given: View | undefined, hook: string): View {
  const context = use(ViewContext);
  const view = given ?? context?.view;
  if (!view) {
    throw new Error(`${hook} must be called inside a <Timeline.Root>.`);
  }
  return view;
}

/** The View of the Root above, to read its state or to pan and zoom it from a component inside the Root. */
export function useView(): View {
  return useViewOr(undefined, 'useView');
}

/** The Viewport of the Root above, or of `view` for a component outside the Root. The component renders again when it changes. */
export function useViewport(view?: View): Viewport {
  return useValue(useViewOr(view, 'useViewport').state.viewport);
}

/**
 * The ticks of the Ruler of the Root above, or of `view` for a component outside the Root, for the times that show.
 * The component renders again when they change.
 */
export function useTicks(view?: View): readonly Tick[] {
  return useValue(useViewOr(view, 'useTicks').state.ticks);
}

/** The current time, updated ten times a second while playing. `useTimeline().now()` is exact. */
export function useTime(): number {
  return useValue(useTimeline().state.time);
}

/** Whether the Clock of the Timeline above is playing. The component renders again when it starts or stops. */
export function usePlaying(): boolean {
  return useValue(useTimeline().state.playing);
}
