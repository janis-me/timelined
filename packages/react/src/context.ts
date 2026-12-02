import type { Item, Tick, TimelineInstance, View, VisibleTrack } from '@timelined/core';
import type { ViewDom } from '@timelined/dom';
import { type ComponentType, type Context, createContext } from 'react';

/**
 * Renders one Item. It gets the Item and renders a `Timeline.Item`. `TItem` is the Item type of the app, so a component
 * reads its own fields without a cast: `function Clip({ item }: { item: Clip }) { ... }`.
 */
export type ItemComponent<TItem extends Item = Item> = ComponentType<{ item: TItem }>;

/**
 * The components of the Items, by `type`. An Item without a type uses the key `default`. Each one names the Item type
 * it renders, which nothing checks against `type`: the Item type of each component is the claim of the app, as the
 * node types of React Flow are.
 */
// biome-ignore lint/suspicious/noExplicitAny: a component typed with a narrower Item fits only with any, as React's parameters are contravariant.
export type ItemComponents = Readonly<Record<string, ItemComponent<any>>>;

/** The Timeline that a `Provider` or a `Root` gives to everything below it. */
export const TimelineContext: Context<TimelineInstance | null> = createContext<TimelineInstance | null>(null);

interface ViewContextValue {
  view: View;
  /** Registers the elements of the Parts for the View. */
  dom: ViewDom;
  itemComponents: ItemComponents;
  /** The id of the root element, for the Parts that point at it. */
  rootId: string;
}

/** What a `Root` gives to the Parts inside it. */
export const ViewContext: Context<ViewContextValue | null> = createContext<ViewContextValue | null>(null);

/** The Track that the Parts below render. */
export const VisibleTrackContext: Context<VisibleTrack | null> = createContext<VisibleTrack | null>(null);

/** The Item that the Parts below render. */
export const ItemContext: Context<Item | null> = createContext<Item | null>(null);

/** The tick that the Parts below render. */
export const TickContext: Context<Tick | null> = createContext<Tick | null>(null);
