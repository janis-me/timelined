import { createTimeline, type Selection } from '@timelined/core';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';

function timelineWithTwoItems() {
  return createTimeline({
    plugins: editorPreset(),
    defaultItems: [
      { id: 'a', start: 0, duration: 1000 },
      { id: 'b', start: 2000, duration: 1000 },
    ],
  });
}

describe('the select Command', () => {
  it('replaces the Selection with the given Items', () => {
    const timeline = timelineWithTwoItems();

    timeline.commands.select({ ids: ['a'] });
    timeline.commands.select({ ids: ['b'] });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['b'] });
  });

  it('notifies a subscriber of the Selection once per change', () => {
    const timeline = timelineWithTwoItems();
    const seen: Selection[] = [];
    timeline.state.selection.subscribe(selection => seen.push(selection));

    timeline.commands.select({ ids: ['a'] });

    expect(seen).toEqual([{ kind: 'item', ids: ['a'] }]);
  });

  it('keeps the Selection object when the same Items are selected again', () => {
    const timeline = timelineWithTwoItems();
    timeline.commands.select({ ids: ['a'] });
    const before = timeline.state.selection.get();
    const seen: Selection[] = [];
    timeline.state.selection.subscribe(selection => seen.push(selection));

    timeline.commands.select({ ids: ['a'] });

    expect(timeline.state.selection.get()).toBe(before);
    expect(seen).toEqual([]);
  });
});

describe('the clearSelection Command', () => {
  it('empties the Selection', () => {
    const timeline = timelineWithTwoItems();
    timeline.commands.select({ ids: ['a', 'b'] });

    timeline.commands.clearSelection();

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });
});
