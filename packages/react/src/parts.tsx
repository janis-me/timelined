import {
  type AnyItem,
  type AnyTrack,
  createTimeline,
  createView,
  type TimelineInstance,
  type TimelineOptions,
  type TrackRow,
  type ViewOptions,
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
import { type ItemComponent, ItemContext, RowContext, TimelineContext, ViewContext } from './context';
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
  /** The component for each Item type. An Item without a type has the type `default`. */
  itemComponents?: Record<string, ItemComponent>;
}

const noItemComponents: Record<string, ItemComponent> = {};

/** One View. The View options are read once. */
export function Root({
  timeline: external,
  itemComponents = noItemComponents,
  defaultStart,
  defaultZoom,
  minZoom,
  maxZoom,
  children,
  ...divProps
}: RootProps): ReactNode {
  const provided = use(TimelineContext);
  const [own] = useState(() => (external || provided ? null : createTimeline()));
  const timeline = external ?? provided ?? own;
  if (!timeline) {
    throw new Error('<Timeline.Root> lost its Timeline: the timeline prop or the Provider was removed.');
  }

  const [instances] = useState(() => {
    const view = createView(timeline, { defaultStart, defaultZoom, minZoom, maxZoom });
    return { view, dom: createViewDom(view) };
  });
  const context = useMemo(() => ({ ...instances, itemComponents }), [instances, itemComponents]);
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
  /** Renders one row. Without it, every row is a `Track` with a `Lane`. `track` is undefined for the row of a Timeline without Tracks. */
  children?: (props: { track: AnyTrack | undefined; row: TrackRow }) => ReactNode;
}

function defaultRow(): ReactNode {
  return (
    <Track>
      <Lane />
    </Track>
  );
}

/** Holds the rows and renders each one. */
export function Tracks({ children = defaultRow, ...divProps }: TracksProps): ReactNode {
  const timeline = useTimeline();
  const rows = useValue(timeline.state.rows);
  const tracks = useValue(timeline.state.tracks);
  return (
    <div {...divProps} data-timelined="tracks">
      {rows.map(row => (
        <RowContext key={row.trackId ?? ''} value={row}>
          {children({ track: row.trackId === undefined ? undefined : tracks.get(row.trackId), row })}
        </RowContext>
      ))}
    </div>
  );
}

function useRow(part: string): TrackRow {
  const row = use(RowContext);
  if (!row) {
    throw new Error(`<Timeline.${part}> must be rendered inside a <Timeline.Tracks>.`);
  }
  return row;
}

/** One row. */
export function Track(divProps: DivProps): ReactNode {
  const row = useRow('Track');
  // biome-ignore lint/a11y/useSemanticElements: a row holds Items that are positioned in time, which a table row cannot do
  // biome-ignore lint/a11y/useFocusableInteractive: a row is a container, its cells take focus
  return <div role="row" aria-level={row.level} {...divProps} data-timelined="track" />;
}

export function TrackHeader(divProps: DivProps): ReactNode {
  useRow('TrackHeader');
  // biome-ignore lint/a11y/useSemanticElements: see Track
  // biome-ignore lint/a11y/useFocusableInteractive: a header holds the app's own controls, which take focus themselves
  return <div role="rowheader" {...divProps} data-timelined="track-header" />;
}

function DefaultItem({ item }: { item: AnyItem }): ReactNode {
  return <Item>{item.label ?? item.id}</Item>;
}

/** Holds the Items of its row and renders each one. */
export function Lane(divProps: Omit<DivProps, 'children'>): ReactNode {
  const { view, dom, itemComponents } = useViewContext('Lane');
  const row = useRow('Lane');
  const items = useItems();
  const ids = useValue(view.visibleItems(row.trackId));
  const ref = useCallback((element: HTMLDivElement) => dom.lane(element), [dom]);
  return (
    <div {...divProps} data-timelined="lane" ref={ref}>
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
    throw new Error('<Timeline.Item> must be rendered inside a <Timeline.Lane>.');
  }
  const { id } = item;
  const ref = useCallback((element: HTMLDivElement) => dom.item(id, element), [dom, id]);
  const point = item.duration === undefined ? '' : undefined;
  // biome-ignore lint/a11y/useSemanticElements: an Item is positioned in time, which a table cell cannot be
  // biome-ignore lint/a11y/useFocusableInteractive: the tabindex is not a prop of this Part, the DOM package owns it
  return <div role="gridcell" {...divProps} data-timelined="item" data-point={point} ref={ref} />;
}
