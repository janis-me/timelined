import type { AnyItem, TimelineInstance, View } from '@timelined/core';
import type { ViewDom } from '@timelined/dom';
import { type Context, createContext } from 'react';

export const TimelineContext: Context<TimelineInstance | null> = createContext<TimelineInstance | null>(null);

/** What a `Root` gives to the Parts inside it. */
export const ViewContext: Context<{ view: View; dom: ViewDom } | null> = createContext<{
  view: View;
  dom: ViewDom;
} | null>(null);

/** The Item that the Parts below render. */
export const ItemContext: Context<AnyItem | null> = createContext<AnyItem | null>(null);
