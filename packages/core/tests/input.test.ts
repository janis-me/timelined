import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it } from 'vitest';

function viewWithTwoItems() {
  const timeline = createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 1000 },
      { id: 'b', start: 2000, duration: 1000 },
    ],
  });
  return { timeline, view: createView(timeline) };
}

describe('a click', () => {
  it('on an Item selects it', () => {
    const { timeline, view } = viewWithTwoItems();

    view.input({ type: 'click', target: { kind: 'item', id: 'a' } });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });

  it('on another Item replaces the Selection', () => {
    const { timeline, view } = viewWithTwoItems();
    view.input({ type: 'click', target: { kind: 'item', id: 'a' } });

    view.input({ type: 'click', target: { kind: 'item', id: 'b' } });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['b'] });
  });

  it('on the empty area clears the Selection', () => {
    const { timeline, view } = viewWithTwoItems();
    timeline.commands.select({ ids: ['a'] });

    view.input({ type: 'click', target: { kind: 'empty' } });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });
});
