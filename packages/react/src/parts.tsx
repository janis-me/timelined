import { createTimeline, createView, type TimelineInstance, type TimelineOptions } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { type ComponentProps, type ReactNode, use, useCallback, useMemo, useState } from 'react';
import { ItemContext, TimelineContext, ViewContext } from './context';
import { useItems } from './hooks';

type DivProps = Omit<ComponentProps<'div'>, 'ref'>;

export type ProviderProps = { children?: ReactNode } & (
  | { timeline: TimelineInstance }
  | (TimelineOptions & { timeline?: undefined })
);

/** Creates the Timeline for everything below it, or provides the one from `timeline`. Renders no element. The options are read once. */
export function Provider({ children, timeline: external, ...options }: ProviderProps): ReactNode {
  const [own] = useState(() => (external ? null : createTimeline(options)));
  return <TimelineContext value={external ?? own}>{children}</TimelineContext>;
}

export interface RootProps extends DivProps {
  /** Instead of a `Provider` above. Without either, the Root creates its own Timeline. */
  timeline?: TimelineInstance;
}

/** One View. */
export function Root({ timeline: external, children, ...divProps }: RootProps): ReactNode {
  const provided = use(TimelineContext);
  const [own] = useState(() => (external || provided ? null : createTimeline()));
  const timeline = external ?? provided ?? own;
  if (!timeline) {
    throw new Error('<Timeline.Root> lost its Timeline: the timeline prop or the Provider was removed.');
  }

  const [instances] = useState(() => {
    const view = createView(timeline);
    return { view, dom: createViewDom(view) };
  });
  const ref = useCallback((element: HTMLDivElement) => instances.dom.root(element), [instances]);

  return (
    <TimelineContext value={timeline}>
      <ViewContext value={instances}>
        <div role="treegrid" {...divProps} data-timelined="root" ref={ref}>
          {children}
        </div>
      </ViewContext>
    </TimelineContext>
  );
}

function DefaultItem(): ReactNode {
  const item = use(ItemContext);
  return <Item>{item?.label ?? item?.id}</Item>;
}

/** Holds the Items and renders each one. */
export function TrackLane(divProps: DivProps): ReactNode {
  const items = useItems();
  const list = useMemo(() => [...items.values()], [items]);
  return (
    <div {...divProps} data-timelined="track-lane">
      {list.map(item => (
        <ItemContext key={item.id} value={item}>
          <DefaultItem />
        </ItemContext>
      ))}
    </div>
  );
}

/** The element of one Item. The DOM package writes its state attributes. */
export function Item(divProps: DivProps): ReactNode {
  const item = use(ItemContext);
  const instances = use(ViewContext);
  if (!item || !instances) {
    throw new Error('<Timeline.Item> must be rendered inside a <Timeline.TrackLane>.');
  }
  const { dom } = instances;
  const { id } = item;
  const ref = useCallback((element: HTMLDivElement) => dom.item(id, element), [dom, id]);
  // biome-ignore lint/a11y/useSemanticElements: an Item is positioned in time, which a table cell cannot be
  // biome-ignore lint/a11y/useFocusableInteractive: the DOM package writes the tabindex
  return <div role="gridcell" {...divProps} data-timelined="item" ref={ref} />;
}
