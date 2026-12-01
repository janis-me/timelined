import {
  type AnyItem,
  type AnyTrack,
  createTimeline,
  createView,
  type Tick as TickData,
  type TimelineInstance,
  type TimelineOptions,
  type View,
  type ViewOptions,
  type VisibleTrack,
} from '@timelined/core';
import { createViewDom, followTime } from '@timelined/dom';
import {
  type ComponentProps,
  type ContextType,
  memo,
  type ReactNode,
  type Ref,
  type RefCallback,
  use,
  useCallback,
  useEffect,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  type ItemComponent,
  ItemContext,
  TickContext,
  TimelineContext,
  ViewContext,
  VisibleTrackContext,
} from './context';
import { useItemOf, useSetOptions, useTicks, useTimeline, useValue } from './hooks';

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

function useViewContext(part: string): NonNullable<ContextType<typeof ViewContext>> {
  const context = use(ViewContext);
  if (!context) {
    throw new Error(`<Timeline.${part}> must be rendered inside a <Timeline.Root>.`);
  }
  return context;
}

export type ProviderProps = { children?: ReactNode } & (
  | { timeline: TimelineInstance }
  | (TimelineOptions & { timeline?: undefined })
);

/** Creates the Timeline for everything below it from its options, or provides the one from `timeline`. Renders no element. */
export function Provider({ children, timeline: external, ...options }: ProviderProps): ReactNode {
  const [own] = useState(() => (external ? null : createTimeline(options)));
  useSetOptions(own, options);
  const timeline = external ?? own;
  // Each user mounts it, so the setups of its Plugins run while one of them is on the page.
  useEffect(() => timeline?.mount(), [timeline]);
  return <TimelineContext value={timeline}>{children}</TimelineContext>;
}

type WithoutViewOptions = { [TName in keyof ViewOptions]?: undefined };

/**
 * The Root makes its own View from the View options, or uses the one in `view`, which then has the options.
 * Its Timeline is the one of that View, or else `timeline`, or else the one of the `Provider` above.
 * Without any of them, the Root creates its own Timeline.
 */
export type RootProps = DivProps & {
  /** The component for each Item type. An Item without a type has the type `default`. */
  itemComponents?: Record<string, ItemComponent>;
  /**
   * Without it, keys work while the Timeline is in use: from a press or the focus inside the Root until a press or
   * the focus outside it. With it, every key that reaches the target counts: an element around the Root, or
   * `document` for keys that work in the whole page. Keys pressed in a control, such as an input or a button,
   * are left to it.
   */
  keyTarget?: HTMLElement | Document | null | undefined;
} & (
    | (ViewOptions & { view?: undefined; timeline?: TimelineInstance })
    /** A View from `useCreateView`, for components outside the Root that need it. */
    | (WithoutViewOptions & { view: View; timeline?: undefined })
  );

const noItemComponents: Record<string, ItemComponent> = {};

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
  snap: true,
  snapPx: true,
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
 * One View. `defaultViewport` is read once.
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
  const { viewOptions, divProps } = splitViewOptions(props);
  const provided = use(TimelineContext);
  const [own] = useState(() => (externalView || external || provided ? null : createTimeline()));
  const timeline = externalView?.timeline ?? external ?? provided ?? own;
  if (!timeline) {
    throw new Error('<Timeline.Root> lost its Timeline: the timeline prop or the Provider was removed.');
  }
  useEffect(() => timeline.mount(), [timeline]);

  const [instances] = useState(() => {
    const view = externalView ?? createView(timeline, viewOptions);
    return { view, ownsView: !externalView, dom: createViewDom(view) };
  });
  if (externalView ? externalView !== instances.view : !instances.ownsView) {
    throw new Error('<Timeline.Root> got another View: its view prop has to stay the same.');
  }
  if (timeline !== instances.view.timeline) {
    throw new Error(
      '<Timeline.Root> got another Timeline: its View is of the first one. Give the Root a key to start over with another.',
    );
  }
  // After every render, so the View has the controlled Viewport, the callback and the other options of this render.
  // A prop that is removed goes back to the default of the View.
  const { defaultViewport: _readOnce, ...ownViewOptions } = viewOptions;
  useSetOptions(instances.ownsView ? instances.view : null, ownViewOptions);
  const context = useMemo(
    () => ({ view: instances.view, dom: instances.dom, itemComponents }),
    [instances, itemComponents],
  );
  const register = useCallback((element: HTMLDivElement) => instances.dom.root(element), [instances]);
  const ref = useComposedRef(register, forwarded);
  const announcerRef = useCallback((element: HTMLDivElement) => instances.dom.announcer(element), [instances]);
  useEffect(() => (keyTarget ? instances.dom.keys(keyTarget) : undefined), [instances, keyTarget]);

  return (
    <TimelineContext value={timeline}>
      <ViewContext value={context}>
        <div role="treegrid" aria-multiselectable="true" {...divProps} data-timelined="root" ref={ref}>
          {children}
        </div>
        {/* Outside the treegrid, which may only hold rows. On the page from the start, so its texts are announced. */}
        <div role="status" aria-live="polite" aria-atomic="true" data-timelined="announcer" ref={announcerRef} />
      </ViewContext>
    </TimelineContext>
  );
}

export interface TracksProps extends Omit<DivProps, 'children'> {
  /** Renders one visible Track. Without it, each is a `Track` with a `TrackLane`. `track` is undefined for the implicit Track of a Timeline without Tracks. */
  children?: (props: { track: AnyTrack | undefined; level: number }) => ReactNode;
}

function defaultTrack(): ReactNode {
  return (
    <Track>
      <TrackLane />
    </Track>
  );
}

/** Holds the Tracks and renders each one. */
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

function useVisibleTrack(part: string): VisibleTrack {
  const visibleTrack = use(VisibleTrackContext);
  if (!visibleTrack) {
    throw new Error(`<Timeline.${part}> must be rendered inside a <Timeline.Tracks>.`);
  }
  return visibleTrack;
}

/** One Track. */
export function Track(divProps: DivProps): ReactNode {
  const visibleTrack = useVisibleTrack('Track');
  // biome-ignore lint/a11y/useSemanticElements: a Track holds Items that are positioned in time, which a table row cannot do
  // biome-ignore lint/a11y/useFocusableInteractive: a Track is a container, its cells take focus
  return <div role="row" aria-level={visibleTrack.level} {...divProps} data-timelined="track" />;
}

export function TrackHeader(divProps: DivProps): ReactNode {
  useVisibleTrack('TrackHeader');
  // biome-ignore lint/a11y/useSemanticElements: see Track
  // biome-ignore lint/a11y/useFocusableInteractive: a header holds the app's own controls, which take focus themselves
  return <div role="rowheader" {...divProps} data-timelined="track-header" />;
}

function DefaultItem({ item }: { item: AnyItem }): ReactNode {
  return <Item>{item.label ?? item.id}</Item>;
}

/** One Item of a lane. It renders again when its Item changes, not when the lane does or another Item changes. */
const LaneItem = memo(function ItemOfLane({ id }: { id: string }): ReactNode {
  const { view, itemComponents } = useViewContext('TrackLane');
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

/** Holds the Items of its Track and renders each one, inside an element that a pan moves. */
export function TrackLane({ ref: forwarded, ...divProps }: Omit<DivProps, 'children'>): ReactNode {
  const { view, dom } = useViewContext('TrackLane');
  const visibleTrack = useVisibleTrack('TrackLane');
  const ids = useValue(view.visibleItems(visibleTrack.trackId));
  const { trackId } = visibleTrack;
  const own = useCallback((element: HTMLDivElement) => dom.trackLane(trackId, element), [dom, trackId]);
  const ref = useComposedRef(own, forwarded);
  const contentRef = useCallback((element: HTMLDivElement) => dom.content(element), [dom]);
  return (
    <div {...divProps} data-timelined="track-lane" ref={ref}>
      <div data-timelined="track-lane-content" ref={contentRef}>
        {ids.map(id => (
          <LaneItem key={id} id={id} />
        ))}
      </div>
    </div>
  );
}

/** The element of one Item. The DOM package writes its state attributes. */
export function Item({ ref: forwarded, ...divProps }: DivProps): ReactNode {
  const { dom } = useViewContext('Item');
  const item = use(ItemContext);
  if (!item) {
    throw new Error('<Timeline.Item> must be rendered inside a <Timeline.TrackLane>.');
  }
  const { id } = item;
  const own = useCallback((element: HTMLDivElement) => dom.item(id, element), [dom, id]);
  const ref = useComposedRef(own, forwarded);
  const point = item.duration === undefined ? '' : undefined;
  // biome-ignore lint/a11y/useSemanticElements: an Item is positioned in time, which a table cell cannot be
  // biome-ignore lint/a11y/useFocusableInteractive: the tabindex is not a prop of this Part, the DOM package owns it
  return <div role="gridcell" {...divProps} data-timelined="item" data-point={point} ref={ref} />;
}

export interface ResizeHandleProps extends DivProps {
  edge: 'start' | 'end';
}

/**
 * The element at the start or the end of an Item that a drag resizes it with. Nothing for a Point, which has no edges,
 * and nothing for an edge that the options of the Item keep from moving.
 * A pointer is its only user: the `resize` Command is the way for keys and assistive technology.
 */
export function ResizeHandle({ edge, ref: forwarded, ...divProps }: ResizeHandleProps): ReactNode {
  const { view, dom } = useViewContext('ResizeHandle');
  const item = use(ItemContext);
  if (!item) {
    throw new Error('<Timeline.ResizeHandle> must be rendered inside a <Timeline.Item>.');
  }
  const own = useCallback((element: HTMLDivElement) => dom.resizeHandle(edge, element), [dom, edge]);
  const ref = useComposedRef(own, forwarded);
  // Read for the render: the Item options can change with an option, a Plugin or the Track of the Item.
  useValue(view.timeline.state.config);
  useValue(view.timeline.state.tracks);
  // A render can still have an Item that a Transaction removed a moment ago.
  const resizable = view.timeline.getItem(item.id) ? view.timeline.getItemOptions(item.id).resizable : 'none';
  if (item.duration === undefined || (resizable !== 'both' && resizable !== edge)) {
    return null;
  }
  return <div aria-hidden="true" {...divProps} data-timelined="resize-handle" data-edge={edge} ref={ref} />;
}

export interface RulerProps extends Omit<DivProps, 'children'> {
  /** Has to render a `Tick`, which is what positions itself at the time of the tick. */
  children?: (tick: TickData) => ReactNode;
  /** Whether a drag on the Ruler moves the Clock with the pointer. True without it. A click always moves it. */
  seekOnDrag?: boolean | undefined;
}

/** The time scale. A click or a drag on it moves the Clock there. Hidden from assistive technology, which gets times from the Items. */
export function Ruler({ children, seekOnDrag, ref: forwarded, ...divProps }: RulerProps): ReactNode {
  const { dom } = useViewContext('Ruler');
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

/** The element of one tick. Without children it shows the label of a major tick. */
export function Tick({ children, ref: forwarded, ...divProps }: DivProps): ReactNode {
  const { dom } = useViewContext('Tick');
  const tick = use(TickContext);
  if (!tick) {
    throw new Error('<Timeline.Tick> must be rendered inside a <Timeline.Ruler>.');
  }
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

/** The line at the current time, over the lanes of the Root. Hidden from assistive technology until it can be moved with keys. */
export function Playhead({ ref: forwarded, ...divProps }: DivProps): ReactNode {
  const { dom } = useViewContext('Playhead');
  const own = useCallback((element: HTMLDivElement) => dom.playhead(element), [dom]);
  const ref = useComposedRef(own, forwarded);
  return <div aria-hidden="true" {...divProps} data-timelined="playhead" ref={ref} />;
}

/** The line at the time that a drag snapped to, over the lanes of the Root. It is a visual cue only. */
export function SnapGuide({ ref: forwarded, ...divProps }: DivProps): ReactNode {
  const { dom } = useViewContext('SnapGuide');
  const own = useCallback((element: HTMLDivElement) => dom.snapGuide(element), [dom]);
  const ref = useComposedRef(own, forwarded);
  return <div aria-hidden="true" {...divProps} data-timelined="snap-guide" ref={ref} />;
}

/**
 * The current time as text, in the format of the TimeModel. The DOM package writes the text, in every frame while
 * the Clock is playing, so this Part does not render again for it.
 */
export function Time({ ref: forwarded, ...spanProps }: Omit<ComponentProps<'span'>, 'children'>): ReactNode {
  const timeline = useTimeline();
  const own = useCallback((element: HTMLSpanElement) => followTime(timeline, element), [timeline]);
  const ref = useComposedRef(own, forwarded);
  return <span {...spanProps} data-timelined="time" ref={ref} />;
}
