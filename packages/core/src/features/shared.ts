import type { CommandCall, CommandDef } from '../commands';
import type { AnyItem } from '../records';
import type { TimelineInstance } from '../timeline';
import type { View } from '../view';

/** The arrow keys and the direction of the Focus each one moves it in. */
export const arrows = { ArrowLeft: 'previous', ArrowRight: 'next', ArrowUp: 'up', ArrowDown: 'down' } as const;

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

/** Ends the Preview without a change. The editing and the grab Plugins both have it, so Escape ends either. */
export const cancel: CommandDef<undefined> = {
  run({ timeline }) {
    if (!timeline.state.preview.get()) {
      return false;
    }
    timeline.setPreview(null);
    return true;
  },
};
