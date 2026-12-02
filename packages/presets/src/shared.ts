import type { AnyItem, TimelineInstance, View } from '@timelined/core';
import { itemOptionsOf } from './item-options';
import type { GrabPart, Messages } from './messages';

/** The arrow keys and the direction of the Focus each one moves it in. */
export const arrows = { ArrowLeft: 'previous', ArrowRight: 'next', ArrowUp: 'up', ArrowDown: 'down' } as const;

/** Whether an id may be selected: an Item whose options allow it, or an id that is not an Item yet. */
export const isSelectable = (timeline: TimelineInstance, id: string): boolean =>
  timeline.getItem(id) === undefined || itemOptionsOf(timeline, id).selectable;

/** The time one key step away: from the View of the key, or without one by the fixed step of the TimeModel or 1. */
export function keyStepFrom(
  timeline: TimelineInstance,
  view: View | null,
  from: number,
  direction: 'earlier' | 'later',
  large: boolean,
): number {
  if (view) {
    return view.stepFrom(from, direction, large);
  }
  const steps = timeline.timeModel.steps;
  return from + (direction === 'later' ? 1 : -1) * ((large ? steps?.large : steps?.small) ?? 1);
}

/** A time as screen readers get it: in the format of the TimeModel, cut to a whole unit. */
export const formatTime = (timeline: TimelineInstance, at: number): string => timeline.timeModel.format(Math.trunc(at));

/**
 * Says a step of keys: where the stepped part of `item`, the one the step is said about, is now, and on which visible
 * Track it is.
 */
export function announceStep(
  timeline: TimelineInstance,
  message: Messages['step'],
  step: { items: readonly AnyItem[]; part: GrabPart; item: AnyItem; time: number; trackChanged: boolean },
): void {
  const { items, part, item, time, trackChanged } = step;
  const trackIndex = timeline.state.visibleTracks
    .get()
    .findIndex(visibleTrack => visibleTrack.trackId === item.trackId);
  timeline.announce(message({ items, part, time, formatted: formatTime(timeline, time), trackIndex, trackChanged }));
}
