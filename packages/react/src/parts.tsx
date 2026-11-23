import {
  type AnyItem,
  type AnyTrack,
  createTimeline,
  createView,
  type TimelineInstance,
  type TimelineOptions,
  type View,
  type ViewOptions,
  type VisibleTrack,
} from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import {
  type ComponentProps,
  type ContextType,
  type ReactNode,
  use,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type ItemComponent, ItemContext, TimelineContext, ViewContext, VisibleTrackContext } from './context';
import { useItems, useTimeline, useValue } from './hooks';

type DivProps = Omit<ComponentProps<'div'>, 'ref'>;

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
  // After every render, so the Timeline has the controlled values and callbacks of this render.
  // A prop that is gone is set to undefined, because `setOptions` keeps what it is not given.
  const previous = useRef<TimelineOptions>({});
  useLayoutEffect(() => {
    const dropped = Object.keys(previous.current).filter(key => !(key in options));
    own?.setOptions({ ...Object.fromEntries(dropped.map(key => [key, undefined])), ...options });
    previous.current = options;
  });
  return <TimelineContext value={external ?? own}>{children}</TimelineContext>;
}

export interface RootProps extends DivProps, ViewOptions {
  /** Instead of a `Provider` above. Without either, the Root creates its own Timeline. */
  timeline?: TimelineInstance;
  /** A View from `useCreateView`. The Root then uses the Timeline of that View and ignores its own View options. */
  view?: View;
  /** The component for each Item type. An Item without a type has the type `default`. */
  itemComponents?: Record<string, ItemComponent>;
}

const noItemComponents: Record<string, ItemComponent> = {};

/** One View. `defaultStart` and `defaultZoom` are read once. */
export function Root({
  timeline: external,
  view: externalView,
  itemComponents = noItemComponents,
  defaultStart,
  defaultZoom,
  minZoom,
  maxZoom,
  viewport,
  onViewportChange,
  children,
  ...divProps
}: RootProps): ReactNode {
  const provided = use(TimelineContext);
  const [own] = useState(() => (externalView || external || provided ? null : createTimeline()));
  const timeline = externalView?.timeline ?? external ?? provided ?? own;
  if (!timeline) {
    throw new Error('<Timeline.Root> lost its Timeline: the timeline prop or the Provider was removed.');
  }

  const [instances] = useState(() => {
    const view =
      externalView ?? createView(timeline, { defaultStart, defaultZoom, minZoom, maxZoom, viewport, onViewportChange });
    return { view, ownsView: !externalView, dom: createViewDom(view) };
  });
  if (externalView ? externalView !== instances.view : !instances.ownsView) {
    throw new Error('<Timeline.Root> got another View: its view prop has to stay the same.');
  }
  // After every render, so the View has the controlled Viewport, the callback and the limits of this render.
  useLayoutEffect(() => {
    if (instances.ownsView) {
      instances.view.setOptions({ minZoom, maxZoom, viewport, onViewportChange });
    }
  });
  const context = useMemo(
    () => ({ view: instances.view, dom: instances.dom, itemComponents }),
    [instances, itemComponents],
  );
  const ref = useCallback((element: HTMLDivElement) => instances.dom.root(element), [instances]);

  return (
    <TimelineContext value={timeline}>
      <ViewContext value={context}>
        <div role="treegrid" {...divProps} data-timelined="root" ref={ref}>
          {children}
        </div>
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

/** Holds the Items of its Track and renders each one. */
export function TrackLane(divProps: Omit<DivProps, 'children'>): ReactNode {
  const { view, dom, itemComponents } = useViewContext('TrackLane');
  const visibleTrack = useVisibleTrack('TrackLane');
  const items = useItems();
  const ids = useValue(view.visibleItems(visibleTrack.trackId));
  const ref = useCallback((element: HTMLDivElement) => dom.trackLane(element), [dom]);
  return (
    <div {...divProps} data-timelined="track-lane" ref={ref}>
      {ids.map(id => {
        const item = items.get(id);
        if (!item) {
          return null;
        }
        const Component = itemComponents[item.type ?? 'default'] ?? DefaultItem;
        return (
          <ItemContext key={id} value={item}>
            <Component item={item} />
          </ItemContext>
        );
      })}
    </div>
  );
}

/** The element of one Item. The DOM package writes its state attributes. */
export function Item(divProps: DivProps): ReactNode {
  const { dom } = useViewContext('Item');
  const item = use(ItemContext);
  if (!item) {
    throw new Error('<Timeline.Item> must be rendered inside a <Timeline.TrackLane>.');
  }
  const { id } = item;
  const ref = useCallback((element: HTMLDivElement) => dom.item(id, element), [dom, id]);
  const point = item.duration === undefined ? '' : undefined;
  // biome-ignore lint/a11y/useSemanticElements: an Item is positioned in time, which a table cell cannot be
  // biome-ignore lint/a11y/useFocusableInteractive: the tabindex is not a prop of this Part, the DOM package owns it
  return <div role="gridcell" {...divProps} data-timelined="item" data-point={point} ref={ref} />;
}
