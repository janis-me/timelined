import { type AnyPlugin, createTimeline, type PartialItemOptions } from '@timelined/core';
import { editingPlugin, selectionPlugin } from '@timelined/plugins';
import { describe, expect, it } from 'vitest';

/** The Span `a` and the Point `marker`, `a` selected. */
function setup(plugin: AnyPlugin, itemOptions: PartialItemOptions = {}) {
  return createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 100 },
      { id: 'marker', start: 200 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
    itemOptions,
    plugins: [plugin],
  });
}

describe('the attributes of the selection Plugin', () => {
  it('say that an Item can be selected, and whether it is', () => {
    const timeline = setup(selectionPlugin());

    expect([timeline.getItemAttributes('a'), timeline.getItemAttributes('marker')]).toEqual([
      { 'data-selectable': '', 'aria-selected': 'true' },
      { 'data-selectable': '', 'aria-selected': 'false' },
    ]);
  });

  it('are none for an Item whose options keep it out of the Selection', () => {
    const timeline = setup(selectionPlugin(), { selectable: false });

    expect(timeline.getItemAttributes('a')).toEqual({});
  });
});

describe('the attributes of the editing Plugin', () => {
  it('say that a Span can be moved and which edges a resize can move', () => {
    const timeline = setup(editingPlugin());

    expect(timeline.getItemAttributes('a')).toEqual({ 'data-movable': '', 'data-resizable': 'both' });
  });

  it('are none for an Item that is not selected while no Plugin brings a select Command, as a drag on it edits nothing', () => {
    const timeline = setup(editingPlugin());

    expect([timeline.getItemAttributes('a'), timeline.getItemAttributes('marker')]).toEqual([
      { 'data-movable': '', 'data-resizable': 'both' },
      {},
    ]);
  });

  it('give a Point no edge to resize', () => {
    const timeline = setup(editingPlugin());
    timeline.setSelection({ kind: 'item', ids: ['marker'] });

    expect(timeline.getItemAttributes('marker')).toEqual({ 'data-movable': '' });
  });

  it('follow the options of the Item', () => {
    const timeline = setup(editingPlugin(), { movable: false, resizable: 'end' });

    expect(timeline.getItemAttributes('a')).toEqual({ 'data-resizable': 'end' });
  });

  it('are none for an Item whose options keep it out of the Selection, to which every edit is made', () => {
    const timeline = setup(editingPlugin(), { selectable: false });

    expect(timeline.getItemAttributes('a')).toEqual({});
  });
});
