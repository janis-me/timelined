import {
  type AnyPlugin,
  type BindableCommands,
  type CheckPlugins,
  createTimeline,
  createView,
  type Item as ItemRecord,
  type Tick as TickData,
  type TimelineInstance,
  type TimelineOptions,
  type Track as TrackRecord,
  type View,
  type ViewOptions,
} from '@timelined/core';
import { createViewDom, followTime } from '@timelined/dom';
import {
  type ComponentProps,
  type Context,
  memo,
  type ReactNode,
  type Ref,
  type RefCallback,
  use,
  useCallback,
  useEffect,
  useId,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  type ItemComponents,
  ItemContext,
  TickContext,
  TimelineContext,
  ViewContext,
  VisibleTrackContext,
} from './context';
import { useItemOf, useMount, useSetOptions, useTicks, useTimeline, useValue } from './hooks';

type DivProps = ComponentProps<'div'>;

const nothing = (): void => undefined;

/**
 * Gives the element to the own ref of the Part and to `forwarded`. The own ref sets the element up for the DOM
 * package. A forwarded ref that changes, as an inline callback does in every render, is swapped on its own, so the
 * element is not set up again, which would end a drag.
 */
function useComposedRef<TElement>(
  own: (element: TElement) => () => void,
  forwarded: Ref<TElement> | undefined,
): RefCallback<TElement> {
  const slot = useRef<{
    element: TElement | null;
    /** The ref that has the element now. */
    forwarded: Ref<TElement> | undefined;
    /** The ref of the last render, which a new element gets. */
    latest: Ref<TElement> | undefined;
    undo: () => void;
  }>({ element: null, forwarded, latest: forwarded, undo: nothing });
  // Before React attaches refs in the same commit, so an element that is set up again gets the ref of this render.
  useInsertionEffect(() => {
    slot.current.latest = forwarded;
  }, [forwarded]);
  const ref = useCallback(
    (element: TElement) => {
      const current = slot.current;
      const undoOwn = own(element);
      current.element = element;
      current.forwarded = current.latest;
      current.undo = setRef(current.forwarded, element);
      return () => {
        current.undo();
        current.undo = nothing;
        current.element = null;
        undoOwn();
      };
    },
    [own],
  );
  // After React attached refs in the same commit. A ref that changed alone is swapped here.
  useLayoutEffect(() => {
    const current = slot.current;
    if (current.forwarded === forwarded) {
      return;
    }
    current.undo();
    current.forwarded = forwarded;
    current.undo = current.element === null ? nothing : setRef(forwarded, current.element);
  }, [forwarded]);
  return ref;
}

function setRef<TElement>(ref: Ref<TElement> | undefined, element: TElement): () => void {
  if (typeof ref === 'function') {
    const cleanup = ref(element);
    return typeof cleanup === 'function' ? cleanup : () => ref(null);
  }
  if (ref) {
    ref.current = element;
    return () => {
      ref.current = null;
    };
  }
  return nothing;
}

/** The value of a context that the Part `parent` gives. Throws when the Part `part` is not rendered inside it. */
function useInside<T>(context: Context<T | null>, part: string, parent: string): T {
  const value = use(context);
  if (value === null) {
    throw new Error(`<Timeline.${part}> must be rendered inside a <Timeline.${parent}>.`);
  }
  return value;
}

/** The props of a Provider that provides a Timeline made elsewhere, such as with `useCreateTimeline`. */
export interface ProviderTimelineProps {
  children?: ReactNode;
  /** The Timeline for everything below the Provider. */
  timeline: TimelineInstance;
}

/**
 * The props of a Provider that creates its Timeline: the options of `createTimeline`, typed by the list of Plugins in
 * the same way.
 */
export type ProviderOptionsProps<
  TItem extends ItemRecord = ItemRecord,
  TPlugins extends readonly AnyPlugin<TItem>[] = readonly AnyPlugin<TItem>[],
> = Omit<TimelineOptions<TItem, BindableCommands<TPlugins>>, 'plugins'> & {
  children?: ReactNode;
  plugins?: TPlugins | undefined;
  timeline?: undefined;
};

/** The props of a Provider: a Timeline, or the options to create one from. */
export type ProviderProps<
  TItem extends ItemRecord = ItemRecord,
  TPlugins extends readonly AnyPlugin<TItem>[] = readonly AnyPlugin<TItem>[],
> = ProviderTimelineProps | (ProviderOptionsProps<TItem, TPlugins> & CheckPlugins<TPlugins>);

/**
 * Provides the Timeline of `timeline` to everything below it, or creates one from its options, which it gets in every
 * render. The options are typed as those of `createTimeline`: a list of Plugins that disagree on a Command does not
 * compile, and the Bindings name the Commands of the list. The Provider mounts the Timeline while it is on the page.
 * Renders no element.
 */
export function Provider<
  TItem extends ItemRecord = ItemRecord,
  const TPlugins extends readonly AnyPlugin<TItem>[] = readonly AnyPlugin<TItem>[],
>(props: ProviderProps<TItem, TPlugins>): ReactNode {
  // The cast: the props were checked against the list of Plugins, and the Timeline reads them as plain options.
  const {
    children,
    timeline: external,
    ...options
  } = props as { children?: ReactNode } & (ProviderTimelineProps | (TimelineOptions & { timeline?: undefined }));
  const [own] = useState(() => (external ? null : createTimeline(options)));
  useSetOptions(own, options);
  const timeline = external ?? own;
  useMount(timeline);
  return <TimelineContext value={timeline}>{children}</TimelineContext>;
}

/** What every Root takes, whichever way it gets its View. */
export interface RootBaseProps extends DivProps {
  /** The component for each Item type. An Item without a type has the type `default`. */
  itemComponents?: ItemComponents | undefined;
  /**
   * Without it, keys work while the Timeline is in use: from a press or the focus inside the Root until a press or
   * the focus outside it. With it, every key that reaches the target counts: an element around the Root, or
   * `document` for keys that work in the whole page. Keys pressed in a control, such as an input or a button,
   * are left to it.
   */
  keyTarget?: HTMLElement | Document | null | undefined;
}

/**
 * The props of a Root that makes its own View from the View options. `defaultViewport` is read once, the other options
 * in every render. A View option that is removed goes back to its default.
 */
export interface RootOptionsProps extends RootBaseProps, ViewOptions {
  view?: undefined;
  /**
   * The Timeline of the View. Without it, the one of the Provider above, or else a Timeline that the Root creates.
   * It has to stay the same: give the Root a key to start over with another.
   */
  timeline?: TimelineInstance;
}

type WithoutViewOptions = { [TName in keyof ViewOptions]?: undefined };

/** The props of a Root that renders a View made elsewhere. That View has the View options, so the Root takes none. */
export interface RootViewProps extends RootBaseProps, WithoutViewOptions {
  /**
   * A View from `useCreateView`, for components outside the Root that need it. The Timeline of the Root is the one of
   * this View. It has to stay the same.
   */
  view: View;
  timeline?: undefined;
}

/** The props of a Root: the View options, or a View. */
export type RootProps = RootOptionsProps | RootViewProps;

const noItemComponents: ItemComponents = {};

/** Every option of a View. The type fails when a View gets an option that is not here, so Root passes each one on. */
const VIEW_OPTIONS = {
  viewport: true,
  onViewportChange: true,
  defaultViewport: true,
  overscan: true,
  minTickPx: true,
  minLabelPx: true,
  minZoom: true,
  maxZoom: true,
  panBounds: true,
  step: true,
  largeStep: true,
} satisfies Record<keyof ViewOptions, true>;

/** The props of Root that are options of its View, and the others, which go to the element. */
function splitViewOptions(props: Record<string, unknown>): { viewOptions: ViewOptions; divProps: DivProps } {
  const viewOptions: Record<string, unknown> = {};
  const divProps: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    (Object.hasOwn(VIEW_OPTIONS, key) ? viewOptions : divProps)[key] = value;
  }
  // The casts: the keys were sorted by the list of View options.
  return { viewOptions: viewOptions as ViewOptions, divProps: divProps as DivProps };
}

/**
 * The element of one View, which the Parts that show the View, such as `TrackLane` and `Ruler`, are rendered inside.
 * It makes its own View, or renders the one of `view`. Its Timeline is the one of that View, or else `timeline`, or else the one of the
 * Provider above, or else one that the Root creates. It mounts its Timeline while it is on the page.
 * Items and ticks render once the lanes have a width, so a Root that is not displayed renders none.
 */
export function Root({
  timeline: external,
  view: externalView,
  itemComponents = noItemComponents,
  keyTarget,
  children,
  ref: forwarded,
  ...props
}: RootProps): ReactNode {
  const { viewOptions, divProps: givenDivProps } = splitViewOptions(props);
  // An id for the Parts that point at the root, such as the Navigator, unless the app gives one.
  const generatedId = useId();
  const rootId = givenDivProps.id ?? generatedId;
  const divProps = { ...givenDivProps, id: rootId };
  const provided = use(TimelineContext);
  const [own] = useState(() => (externalView || external || provided ? null : createTimeline()));
  const timeline = externalView?.timeline ?? external ?? provided ?? own;
  if (!timeline) {
    throw new Error('<Timeline.Root> lost its Timeline: its timeline prop or the Provider above it was removed.');
  }
  useMount(timeline);

  const [instances] = useState(() => {
    const view = externalView ?? createView(timeline, viewOptions);
    return { view, ownsView: !externalView, dom: createViewDom(view) };
  });
  if (externalView ? externalView !== instances.view : !instances.ownsView) {
    throw new Error('<Timeline.Root> got another View: its view prop must stay the same.');
  }
  if (timeline !== instances.view.timeline) {
    throw new Error(
      '<Timeline.Root> got another Timeline: its View belongs to the first one. Give the Root a key to start over with another.',
    );
  }
  // After every render, so the View has the controlled Viewport, the callback and the other options of this render.
  // A prop that is removed goes back to the default of the View.
  const { defaultViewport: _readOnce, ...ownViewOptions } = viewOptions;
  useSetOptions(instances.ownsView ? instances.view : null, ownViewOptions);
  const context = useMemo(
    () => ({ view: instances.view, dom: instances.dom, itemComponents, rootId }),
    [instances, itemComponents, rootId],
  );
  const register = useCallback((element: HTMLDivElement) => instances.dom.root(element), [instances]);
  const ref = useComposedRef(register, forwarded);
  const announcerRef = useCallback((element: HTMLDivElement) => instances.dom.announcer(element), [instances]);
  useEffect(() => (keyTarget ? instances.dom.keys(keyTarget) : undefined), [instances, keyTarget]);

  return (
    <TimelineContext value={timeline}>
      <ViewContext value={context}>
        <div role="treegrid" {...divProps} data-timelined="root" ref={ref}>
          {children}
        </div>
        {/* Outside the treegrid, which may only hold rows. On the page from the start, so its texts are announced. */}
        <div role="status" aria-live="polite" aria-atomic="true" data-timelined="announcer" ref={announcerRef} />
      </ViewContext>
    </TimelineContext>
  );
}

/** The props of `Tracks`: those of a div, with a function as children. */
export interface TracksProps extends Omit<DivProps, 'children'> {
  /** Renders one visible Track. Without it, each is a `Track` with a `TrackLane`. `track` is undefined for the implicit Track of a Timeline without Tracks. */
  children?: (props: { track: TrackRecord | undefined; level: number }) => ReactNode;
}

function defaultTrack(): ReactNode {
  return (
    <Track>
      <TrackLane />
    </Track>
  );
}

/** Holds the Tracks that are not below a collapsed one, in display order, and renders each one. */
export function Tracks({ children = defaultTrack, ...divProps }: TracksProps): ReactNode {
  const timeline = useTimeline();
  const visibleTracks = useValue(timeline.state.visibleTracks);
  const tracks = useValue(timeline.state.tracks);
  return (
    <div {...divProps} data-timelined="tracks">
      {visibleTracks.map(visibleTrack => (
        <VisibleTrackContext key={visibleTrack.trackId ?? ''} value={visibleTrack}>
          {children({
            track: visibleTrack.trackId === undefined ? undefined : tracks.get(visibleTrack.trackId),
            level: visibleTrack.level,
          })}
        </VisibleTrackContext>
      ))}
    </div>
  );
}

/**
 * The row of one Track, with its level in the tree of Tracks, and for a Track with Tracks below it whether they are
 * shown (`aria-expanded`). It holds a `TrackHeader` and a `TrackLane`.
 */
export function Track(divProps: DivProps): ReactNode {
  const visibleTrack = useInside(VisibleTrackContext, 'Track', 'Tracks');
  return (
    // biome-ignore lint/a11y/useSemanticElements: a Track holds Items that are positioned in time, which a table row cannot do
    // biome-ignore lint/a11y/useFocusableInteractive: a Track is a container, its cells take focus
    <div
      role="row"
      aria-level={visibleTrack.level}
      aria-expanded={visibleTrack.expanded}
      {...divProps}
      data-timelined="track"
    />
  );
}

/** The header of a Track, for its name and the controls of the app, such as a mute button. */
export function TrackHeader(divProps: DivProps): ReactNode {
  useInside(VisibleTrackContext, 'TrackHeader', 'Tracks');
  // biome-ignore lint/a11y/useSemanticElements: see Track
  // biome-ignore lint/a11y/useFocusableInteractive: a header holds the app's own controls, which take focus themselves
  return <div role="rowheader" {...divProps} data-timelined="track-header" />;
}

function DefaultItem({ item }: { item: ItemRecord }): ReactNode {
  return <Item>{item.label ?? item.id}</Item>;
}

/** One Item of a lane. It renders again when its Item changes, not when the lane does or another Item changes. */
const LaneItem = memo(function ItemOfLane({ id }: { id: string }): ReactNode {
  const { view, itemComponents } = useInside(ViewContext, 'TrackLane', 'Root');
  const item = useItemOf(view.timeline, id);
  if (!item) {
    return null;
  }
  const Component = itemComponents[item.type ?? 'default'] ?? DefaultItem;
  return (
    <ItemContext value={item}>
      <Component item={item} />
    </ItemContext>
  );
});

/**
 * Holds the Items of its Track that the View renders, which are those in its window and the ones that the Focus or a
 * Preview needs, and renders each one with the component for its type, inside an element that a pan moves. Without
 * one it renders an empty cell (`data-timelined="empty-cell"`), as a row of the grid needs a cell.
 */
export function TrackLane({ ref: forwarded, ...divProps }: Omit<DivProps, 'children'>): ReactNode {
  const { view, dom } = useInside(ViewContext, 'TrackLane', 'Root');
  const { trackId } = useInside(VisibleTrackContext, 'TrackLane', 'Tracks');
  const ids = useValue(view.visibleItems(trackId));
  const own = useCallback((element: HTMLDivElement) => dom.trackLane(trackId, element), [dom, trackId]);
  const ref = useComposedRef(own, forwarded);
  const contentRef = useCallback((element: HTMLDivElement) => dom.content(element), [dom]);
  return (
    <div {...divProps} data-timelined="track-lane" ref={ref}>
      <div data-timelined="track-lane-content" ref={contentRef}>
        {ids.map(id => (
          <LaneItem key={id} id={id} />
        ))}
        {/* A row of the grid needs a cell, also for a Track without a header and without an Item on screen. */}
        {/* biome-ignore lint/a11y/useSemanticElements: see Item */}
        {/* biome-ignore lint/a11y/useFocusableInteractive: an empty cell has nothing to act on */}
        {ids.length === 0 ? <div role="gridcell" data-timelined="empty-cell" /> : null}
      </div>
    </div>
  );
}

/**
 * The element of one Item, which an Item component renders. The DOM package places it and writes its state
 * attributes, its tabindex and its ARIA attributes. A Point gets `data-point`.
 */
export function Item({ ref: forwarded, ...divProps }: DivProps): ReactNode {
  const { dom } = useInside(ViewContext, 'Item', 'Root');
  const { id, duration } = useInside(ItemContext, 'Item', 'TrackLane');
  const own = useCallback((element: HTMLDivElement) => dom.item(id, element), [dom, id]);
  const ref = useComposedRef(own, forwarded);
  const point = duration === undefined ? '' : undefined;
  // biome-ignore lint/a11y/useSemanticElements: an Item is positioned in time, which a table cell cannot be
  // biome-ignore lint/a11y/useFocusableInteractive: the tabindex is not a prop of this Part, the DOM package owns it
  return <div role="gridcell" {...divProps} data-timelined="item" data-point={point} ref={ref} />;
}

/** The props of `ResizeHandle`: those of a div, and the edge it resizes. */
export interface ResizeHandleProps extends DivProps {
  /** The edge of the Item that a drag of the handle moves. */
  edge: 'start' | 'end';
}

/**
 * The element at the start or the end of an Item that a drag resizes it with. Nothing for a Point, which has no edges.
 * base.css hides it at an edge that no resize can move, from `data-resizable` of the Item.
 * A pointer is its only user: the `resize` Command is the way for keys and assistive technology.
 */
export function ResizeHandle({ edge, ref: forwarded, ...divProps }: ResizeHandleProps): ReactNode {
  const { dom } = useInside(ViewContext, 'ResizeHandle', 'Root');
  const item = useInside(ItemContext, 'ResizeHandle', 'Item');
  const own = useCallback((element: HTMLDivElement) => dom.resizeHandle(edge, element), [dom, edge]);
  const ref = useComposedRef(own, forwarded);
  if (item.duration === undefined) {
    return null;
  }
  return <div aria-hidden="true" {...divProps} data-timelined="resize-handle" data-edge={edge} ref={ref} />;
}

/** The props of `Ruler`: those of a div, with a function as children. */
export interface RulerProps extends Omit<DivProps, 'children'> {
  /** Has to render a `Tick`, which is what positions itself at the time of the tick. */
  children?: (tick: TickData) => ReactNode;
  /** Whether a drag on the Ruler moves the Clock with the pointer. True without it. A click always moves it. */
  seekOnDrag?: boolean | undefined;
}

/** The time scale. A click or a drag on it moves the Clock there. Hidden from assistive technology, which gets times from the Items. */
export function Ruler({ children, seekOnDrag, ref: forwarded, ...divProps }: RulerProps): ReactNode {
  const { dom } = useInside(ViewContext, 'Ruler', 'Root');
  const ticks = useTicks();
  const own = useCallback((element: HTMLDivElement) => dom.ruler(element, { seekOnDrag }), [dom, seekOnDrag]);
  const ref = useComposedRef(own, forwarded);
  const contentRef = useCallback((element: HTMLDivElement) => dom.content(element), [dom]);
  return (
    <div aria-hidden="true" {...divProps} data-timelined="ruler" ref={ref}>
      <div data-timelined="ruler-content" ref={contentRef}>
        {ticks.map(tick => (
          <TickContext key={tick.time} value={tick}>
            {children ? children(tick) : <Tick />}
          </TickContext>
        ))}
      </div>
    </div>
  );
}

/** The element of one tick, which the DOM package places at its time. Without children it shows the label of a major tick. */
export function Tick({ children, ref: forwarded, ...divProps }: DivProps): ReactNode {
  const { dom } = useInside(ViewContext, 'Tick', 'Root');
  const tick = useInside(TickContext, 'Tick', 'Ruler');
  const { time } = tick;
  const own = useCallback((element: HTMLDivElement) => dom.tick(time, element), [dom, time]);
  const ref = useComposedRef(own, forwarded);
  // `null` as children shows nothing, also for a major tick.
  const content = children === undefined ? tick.label : children;
  return (
    <div {...divProps} data-timelined="tick" data-level={tick.level} ref={ref}>
      {content}
    </div>
  );
}

/**
 * The line at the current time, over the lanes of the Root. The DOM package moves it in every frame while the Clock
 * is playing, so this Part does not render again for it. Hidden from assistive technology until it can be moved with
 * keys.
 */
export function Playhead({ ref: forwarded, ...divProps }: DivProps): ReactNode {
  const { dom } = useInside(ViewContext, 'Playhead', 'Root');
  const own = useCallback((element: HTMLDivElement) => dom.playhead(element), [dom]);
  const ref = useComposedRef(own, forwarded);
  return <div aria-hidden="true" {...divProps} data-timelined="playhead" ref={ref} />;
}

/**
 * The horizontal scrollbar of the View: a track, which gets the props, and its thumb, which covers the part of the
 * extent of the Items that the View shows. A drag of the thumb pans, and a press beside it centers the View there. It
 * is a `scrollbar` of the Root that takes the focus: the arrow keys, Page Up, Page Down, Home and End pan the View. As a
 * tree grid holds only rows, it is in a cell of a row of its own (`data-timelined="navigator-row"`).
 */
export function Navigator({ ref: forwarded, ...divProps }: Omit<DivProps, 'children'>): ReactNode {
  const { dom, rootId } = useInside(ViewContext, 'Navigator', 'Root');
  const thumb = useRef<HTMLDivElement>(null);
  // React sets the ref of the thumb before the one of its track, so the thumb is there.
  const own = useCallback((element: HTMLDivElement) => dom.navigator(element, thumb.current ?? element), [dom]);
  const ref = useComposedRef(own, forwarded);
  return (
    // A row of the tree grid, which may hold only rows, with the scrollbar in its cell.
    // biome-ignore lint/a11y/useSemanticElements: see Track
    // biome-ignore lint/a11y/useFocusableInteractive: the scrollbar in it takes the focus
    <div role="row" data-timelined="navigator-row">
      {/* biome-ignore lint/a11y/useSemanticElements: see Item */}
      {/* biome-ignore lint/a11y/useFocusableInteractive: the scrollbar in it takes the focus */}
      <div role="gridcell">
        {/* The DOM package writes aria-valuenow as the View moves, so a render does not change it again. */}
        <div
          role="scrollbar"
          tabIndex={0}
          aria-controls={rootId}
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          {...divProps}
          data-timelined="navigator"
          ref={ref}
        >
          <div data-timelined="navigator-thumb" ref={thumb} />
        </div>
      </div>
    </div>
  );
}

/** The line at the time that a drag snapped to, over the lanes of the Root. It is a visual cue only. */
export function SnapGuide({ ref: forwarded, ...divProps }: DivProps): ReactNode {
  const { dom } = useInside(ViewContext, 'SnapGuide', 'Root');
  const own = useCallback((element: HTMLDivElement) => dom.snapGuide(element), [dom]);
  const ref = useComposedRef(own, forwarded);
  return <div aria-hidden="true" {...divProps} data-timelined="snap-guide" ref={ref} />;
}

/**
 * The current time as text, in the format of the TimeModel. The DOM package writes the text, in every frame while
 * the Clock is playing, so this Part does not render again for it. It needs a Timeline above, from a Provider or a Root.
 */
export function Time({ ref: forwarded, ...spanProps }: Omit<ComponentProps<'span'>, 'children'>): ReactNode {
  const timeline = useTimeline();
  const own = useCallback((element: HTMLSpanElement) => followTime(timeline, element), [timeline]);
  const ref = useComposedRef(own, forwarded);
  return <span {...spanProps} data-timelined="time" ref={ref} />;
}
