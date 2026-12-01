import type { AnyItem, Tick, TimelineInstance, View, VisibleTrack } from '@timelined/core';
import type { ViewDom } from '@timelined/dom';
import { type ComponentType, type Context, createContext } from 'react';

/** Renders one Item. It gets the Item and renders a `Timeline.Item`. */
export type ItemComponent = ComponentType<{ item: AnyItem }>;

/** The Timeline that a `Provider` or a `Root` gives to everything below it. */
export const TimelineContext: Context<TimelineInstance | null> = createContext<TimelineInstance | null>(null);

interface ViewContextValue {
  view: View;
  /** Registers the elements of the Parts for the View. */
  dom: ViewDom;
  /** By `type` of the Item. An Item without a type uses the key `default`. */
  itemComponents: Record<string, ItemComponent>;
}

/** What a `Root` gives to the Parts inside it. */
export const ViewContext: Context<ViewContextValue | null> = createContext<ViewContextValue | null>(null);

/** The Track that the Parts below render. */
export const VisibleTrackContext: Context<VisibleTrack | null> = createContext<VisibleTrack | null>(null);

/** The Item that the Parts below render. */
export const ItemContext: Context<AnyItem | null> = createContext<AnyItem | null>(null);

/** The tick that the Parts below render. */
export const TickContext: Context<Tick | null> = createContext<Tick | null>(null);
