import { createTimeline, createView } from '@timelined/core';
import { type SelectionRange, selectionPlugin } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';
import type { PresetOptions } from './fixtures/options';

const noMods = { shift: false, alt: false, mod: false, repeat: false };

/**
 * Three Tracks. On `t1`: `before` from 0 to 100, `a` from 100 to 200, `a2` from 200 to 300 and `late` from 600 to 700.
 * On `t2`: `b` from 150 to 250 and the Point `p` at 400. On `t3`: `c` from 250 to 450.
 */
function setup({ plugins = editorPreset(), ...options }: PresetOptions = {}) {
  const timeline = createTimeline({
    defaultTracks: [{ id: 't1' }, { id: 't2' }, { id: 't3' }],
    defaultItems: [
      { id: 'before', trackId: 't1', start: 0, duration: 100 },
      { id: 'a', trackId: 't1', start: 100, duration: 100 },
      { id: 'a2', trackId: 't1', start: 200, duration: 100 },
      { id: 'late', trackId: 't1', start: 600, duration: 100 },
      { id: 'b', trackId: 't2', start: 150, duration: 100 },
      { id: 'p', trackId: 't2', start: 400 },
      { id: 'c', trackId: 't3', start: 250, duration: 200 },
    ],
    ...options,
    plugins,
  });
  const view = createView(timeline);
  const click = (id: string, mods: { shift?: boolean; mod?: boolean } = {}) =>
    view.input({ type: 'click', target: { kind: 'item', id }, x: 0, ...mods });
  const press = (key: string, mods: Partial<typeof noMods> = {}) =>
    view.input({ type: 'key', key, ...noMods, ...mods });
  const selected = () => [...timeline.state.selection.get().ids].sort((x, y) => x.localeCompare(y));
  return { timeline, view, click, press, selected };
}

describe('a click with the Mod key', () => {
  it('adds the Item to the Selection', () => {
    const { click, selected } = setup();
    click('a');

    click('b', { mod: true });

    expect(selected()).toEqual(['a', 'b']);
  });

  it('takes a selected Item out of the Selection', () => {
    const { click, selected } = setup();
    click('a');
    click('b', { mod: true });

    click('a', { mod: true });

    expect(selected()).toEqual(['b']);
  });

  it('moves the Focus to the Item', () => {
    const { timeline, click } = setup();
    click('a');

    click('b', { mod: true });

    expect(timeline.state.focus.get()?.id).toBe('b');
  });
});

describe('a click with Shift', () => {
  it('selects the Items that overlap the time between the anchor and the Item, on the Tracks between them', () => {
    const { click, selected } = setup();
    click('a');

    click('c', { shift: true });

    expect(selected()).toEqual(['a', 'a2', 'b', 'c', 'p']);
  });

  it('leaves out an Item that only touches the time span', () => {
    const { click, selected } = setup();
    click('a');

    click('b', { shift: true });

    expect(selected()).toEqual(['a', 'a2', 'b']);
  });

  it('works from a later Item to an earlier one', () => {
    const { click, selected } = setup();
    click('c');

    click('a', { shift: true });

    expect(selected()).toEqual(['a', 'a2', 'b', 'c', 'p']);
  });

  it('replaces the range of the Shift-click before it, from the same anchor', () => {
    const { click, selected } = setup();
    click('a');
    click('c', { shift: true });

    click('b', { shift: true });

    expect(selected()).toEqual(['a', 'a2', 'b']);
  });

  it('shrinks back to the anchor with a Shift-click on the anchor', () => {
    const { click, selected } = setup();
    click('a');
    click('c', { shift: true });

    click('a', { shift: true });

    expect(selected()).toEqual(['a']);
  });

  it('shrinks back to the anchor also when another Item overlaps it on its Track', () => {
    const { timeline, click, selected } = setup();
    timeline.transact(tx => tx.updateItem('a2', { start: 150 }));
    click('a');
    click('c', { shift: true });

    click('a', { shift: true });

    expect(selected()).toEqual(['a']);
  });

  it('replaces the range before it also when the end of that range was removed', () => {
    const { timeline, click, selected } = setup();
    click('a');
    click('c', { shift: true });
    timeline.transact(tx => tx.removeItem('c'));

    click('a2', { shift: true });

    expect(selected()).toEqual(['a', 'a2']);
  });

  it('keeps the Items that a Mod-click added before the anchor moved', () => {
    const { click, selected } = setup();
    click('late');
    click('a', { mod: true });

    click('b', { shift: true });

    expect(selected()).toEqual(['a', 'a2', 'b', 'late']);
  });

  it('keeps the anchor when a Mod-click takes an Item out', () => {
    const { click, selected } = setup();
    click('a');
    click('b', { mod: true });
    click('b', { mod: true });

    click('a2', { shift: true });

    expect(selected()).toEqual(['a', 'a2', 'b']);
  });

  it('wins over Mod when both are held', () => {
    const { click, selected } = setup();
    click('a');

    click('a2', { shift: true, mod: true });

    expect(selected()).toEqual(['a', 'a2']);
  });

  it('counts a Point on the edge of the time span', () => {
    const { timeline, click, selected } = setup();
    timeline.transact(tx => tx.updateItem('p', { start: 250 }));
    click('a');

    click('b', { shift: true });

    expect(selected()).toEqual(['a', 'a2', 'b', 'p']);
  });

  it('keeps the Selection and adds the Item when the anchor was removed', () => {
    const { timeline, click, selected } = setup();
    click('late');
    click('a', { mod: true });
    timeline.transact(tx => tx.removeItem('a'));

    click('c', { shift: true });

    expect(selected()).toEqual(['c', 'late']);
  });

  it('keeps the range of an anchor that was removed and adds the Item', () => {
    const { timeline, click, selected } = setup();
    click('a');
    click('c', { shift: true });
    timeline.transact(tx => tx.removeItem('a'));

    click('late', { shift: true });

    expect(selected()).toEqual(['a2', 'b', 'c', 'late', 'p']);
  });

  it('keeps the Selection and adds nothing when the anchor was removed and the Item is not selectable', () => {
    const { timeline, click, selected } = setup();
    click('late');
    click('a', { mod: true });
    timeline.transact(tx => {
      tx.removeItem('a');
      tx.updateItem('c', { options: { selectable: false } });
    });

    click('c', { shift: true });

    expect(selected()).toEqual(['late']);
  });

  it('selects only the anchor and the Item when one of them is on a Track below a collapsed one', () => {
    const { click, selected } = setup({
      defaultTracks: [{ id: 't1' }, { id: 't2', collapsed: true }, { id: 't3', parentId: 't2' }],
    });
    click('a');

    click('c', { shift: true });

    expect(selected()).toEqual(['a', 'c']);
  });

  it('selects only the Item after clearSelection, which drops the anchor', () => {
    const { timeline, click, selected } = setup();
    click('a');
    timeline.commands.clearSelection();

    click('a2', { shift: true });

    expect(selected()).toEqual(['a2']);
  });

  it('selects only the Item when a click on an Item that is not selectable came before', () => {
    const { timeline, click, selected } = setup();
    timeline.transact(tx => tx.updateItem('a', { options: { selectable: false } }));
    click('a');

    click('a2', { shift: true });

    expect(selected()).toEqual(['a2']);
  });

  it('selects only the Item without an anchor', () => {
    const { timeline, click, selected } = setup();
    timeline.commands.selectAll();

    click('b', { shift: true });

    expect(selected()).toEqual(['b']);
  });

  it('leaves out Items that are not selectable', () => {
    const { timeline, click, selected } = setup();
    timeline.transact(tx => tx.updateItem('b', { options: { selectable: false } }));
    click('a');

    click('c', { shift: true });

    expect(selected()).toEqual(['a', 'a2', 'c', 'p']);
  });
});

describe('a click on empty space', () => {
  it('keeps the Selection with Shift', () => {
    const { view, click, selected } = setup();
    click('a');

    view.input({ type: 'click', target: { kind: 'empty' }, x: 0, shift: true });

    expect(selected()).toEqual(['a']);
  });

  it('keeps the Selection with Mod', () => {
    const { view, click, selected } = setup();
    click('a');

    view.input({ type: 'click', target: { kind: 'empty' }, x: 0, mod: true });

    expect(selected()).toEqual(['a']);
  });
});

describe('the selectRange Command', () => {
  it('selects the range from the anchor to the Item with the Focus without an Item', () => {
    const { timeline, click, selected } = setup();
    click('a');
    timeline.commands.focus({ id: 'a2' });

    timeline.commands.selectRange({});

    expect(selected()).toEqual(['a', 'a2']);
  });

  it('leaves the key to the page without a Focus', () => {
    const { timeline } = setup();

    expect(timeline.commands.selectRange({})).toBe(false);
  });

  it('takes its range from the range option of selectionPlugin', () => {
    const { click, selected } = setup({
      plugins: editorPreset({ selection: selectionPlugin({ range: ({ from, to }) => [from.id, to.id] }) }),
    });
    click('a');

    click('c', { shift: true });

    expect(selected()).toEqual(['a', 'c']);
  });

  it('gives the range function the two Items', () => {
    const pairs: string[][] = [];
    const range: SelectionRange = ({ from, to }) => {
      pairs.push([from.id, to.id]);
      return [];
    };
    const { click } = setup({ plugins: editorPreset({ selection: selectionPlugin({ range }) }) });
    click('a');

    click('c', { shift: true });

    expect(pairs).toEqual([['a', 'c']]);
  });
});

describe('the keys for a Selection of several Items', () => {
  it('extend it with Shift and an arrow key', () => {
    const { click, press, selected } = setup();
    click('a');

    press('ArrowRight', { shift: true });

    expect(selected()).toEqual(['a', 'a2']);
  });

  it('move the Focus with Shift and an arrow key', () => {
    const { timeline, click, press } = setup();
    click('a');

    press('ArrowRight', { shift: true });

    expect(timeline.state.focus.get()?.id).toBe('a2');
  });

  it('select only the next Item with Shift and an arrow key when there is no anchor', () => {
    const { timeline, press, selected } = setup();
    timeline.commands.focus({ id: 'a' });
    timeline.commands.selectAll();

    press('ArrowRight', { shift: true });

    expect(selected()).toEqual(['a2']);
  });

  it('extend it across Tracks with Shift and ArrowDown', () => {
    const { click, press, selected } = setup();
    click('a');

    press('ArrowDown', { shift: true });

    expect(selected()).toEqual(['a', 'a2', 'b']);
  });

  it('select the range to the Focus with Shift and Enter, after Mod and an arrow key moved the Focus', () => {
    const { click, press, selected } = setup();
    click('a');
    press('ArrowRight', { mod: true });

    press('Enter', { shift: true });

    expect(selected()).toEqual(['a', 'a2']);
  });

  it('start again from the Focus after a plain arrow key', () => {
    const { click, press, selected } = setup();
    click('a');
    press('ArrowRight');

    press('ArrowRight', { shift: true });

    expect(selected()).toEqual(['a2', 'late']);
  });
});
