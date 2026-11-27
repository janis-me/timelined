import { takesChange } from '../change';
import type { CommandCall, CommandDef } from '../commands';
import type { AnyItem, Gesture, GestureChange } from '../records';
import type { TimelineInstance } from '../timeline';
import type { View } from '../view';

/** Whether the options of an Item let it take a change, as the core decides it for a Gesture. */
export const canTake = (timeline: TimelineInstance, item: AnyItem, change: GestureChange): boolean =>
  takesChange(item, timeline.getItemOptions(item.id), change);

/** Whether an id may be selected: an Item whose options allow it, or an id that is not an Item yet. */
export const isSelectable = (timeline: TimelineInstance, id: string): boolean =>
  timeline.getItem(id) === undefined || timeline.getItemOptions(id).selectable;

export function selectedItems(timeline: TimelineInstance): AnyItem[] {
  return timeline.state.selection.get().ids.flatMap(id => timeline.getItem(id) ?? []);
}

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

/** Runs a Command if a Plugin of the Timeline has it, so a Plugin that is left out turns that part of an input off. */
export function runIfThere(timeline: TimelineInstance, view: View, call: CommandCall): boolean {
  return call.command in timeline.commands && timeline.run(call, view);
}

/** A time as screen readers get it: in the format of the TimeModel, cut to a whole unit. */
export const formatTime = (timeline: TimelineInstance, at: number): string => timeline.timeModel.format(Math.trunc(at));

/** The Item with the Focus among the Items of a Gesture, or else the first one: what a grab is said about. */
export function grabbedItem(timeline: TimelineInstance, current: Gesture, preview: boolean): AnyItem | undefined {
  const focused = timeline.state.focus.get()?.id;
  const id = current.ids.find(other => other === focused) ?? current.ids[0];
  return id === undefined
    ? undefined
    : ((preview ? timeline.state.preview.get()?.items.get(id) : undefined) ?? timeline.getItem(id));
}

/** The time of the grabbed part of an Item: its end for a resize of the end, else its start. */
export function timeOfGrab(current: Gesture, shown: AnyItem): number {
  const isEnd = current.kind === 'resize' && current.edge === 'end';
  return isEnd ? shown.start + (shown.duration ?? 0) : shown.start;
}

/** The time of the grabbed part of that Item, in the Preview or as the Item is. */
export function grabbedTime(timeline: TimelineInstance, current: Gesture, preview = true): number | null {
  const shown = grabbedItem(timeline, current, preview);
  return shown ? timeOfGrab(current, shown) : null;
}

/** Ends the Gesture without a change. The editing and the grab Plugins both have it, so Escape ends either. */
export const cancel: CommandDef<undefined> = {
  run({ timeline }) {
    const current = timeline.state.gesture.get();
    if (!current) {
      return false;
    }
    const grabbed = timeline.state.grab.get() !== null;
    const at = grabbedTime(timeline, current, false);
    timeline.setGesture(null);
    if (grabbed && at !== null) {
      timeline.announce('cancel', { time: at, formatted: formatTime(timeline, at) });
    }
    return true;
  },
};
