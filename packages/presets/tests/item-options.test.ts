import { createTimeline, createView, type Item, type Track } from '@timelined/core';
import { defaultItemOptions, itemOptionsOf } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';
import type { PresetOptions } from './fixtures/options';
import { showChange } from './fixtures/preview';

const unknownItem = expect.objectContaining({ code: 'unknown-item' });

/** `inner` is a Track inside `outer`. `a` is on `inner`, `b` on `outer`, both 100 long and selected. */
function setup(
  { plugins = editorPreset(), ...options }: PresetOptions = {},
  overrides: { a?: Partial<Item>; tracks?: Track[] } = {},
) {
  const timeline = createTimeline({
    defaultTracks: overrides.tracks ?? [{ id: 'outer' }, { id: 'inner', parentId: 'outer' }],
    defaultItems: [
      { id: 'a', trackId: 'inner', start: 100, duration: 100, type: 'clip', ...overrides.a },
      { id: 'b', trackId: 'outer', start: 300, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a', 'b'] },
    ...options,
    plugins,
  });
  const spanOf = (id: string) => {
    const item = timeline.getItem(id);
    return [item?.trackId, item?.start, item?.duration];
  };
  return { timeline, spanOf };
}

describe('the options of an Item', () => {
  it('allow everything without any option', () => {
    const { timeline } = setup();

    expect(itemOptionsOf(timeline, 'a')).toEqual({
      selectable: true,
      movable: true,
      trackChangeable: true,
      resizable: 'both',
      removable: true,
      splittable: true,
    });
  });

  it('are the defaults that defaultItemOptions holds', () => {
    const { timeline } = setup();

    expect(itemOptionsOf(timeline, 'a')).toEqual(defaultItemOptions);
  });

  it('are the defaults below what a level sets', () => {
    const { timeline } = setup({ itemOptions: { movable: false } });

    expect([timeline.getPartialItemOptions('a'), itemOptionsOf(timeline, 'a')]).toEqual([
      { movable: false },
      { ...defaultItemOptions, movable: false },
    ]);
  });

  it('come from the itemOptions of the Timeline', () => {
    const { timeline } = setup({ itemOptions: { movable: false } });

    expect(timeline.getPartialItemOptions('a').movable).toBe(false);
  });

  it('come from the Track before the Timeline', () => {
    const { timeline } = setup(
      { itemOptions: { movable: false } },
      { tracks: [{ id: 'outer' }, { id: 'inner', parentId: 'outer', itemOptions: { movable: true } }] },
    );

    expect(timeline.getPartialItemOptions('a').movable).toBe(true);
  });

  it('come from a Track above the Track of the Item', () => {
    const { timeline } = setup(
      {},
      {
        tracks: [
          { id: 'outer', itemOptions: { removable: false } },
          { id: 'inner', parentId: 'outer' },
        ],
      },
    );

    expect(timeline.getPartialItemOptions('a').removable).toBe(false);
  });

  it('come from the inner Track before the Track above it', () => {
    const { timeline } = setup(
      {},
      {
        tracks: [
          { id: 'outer', itemOptions: { removable: false } },
          { id: 'inner', parentId: 'outer', itemOptions: { removable: true } },
        ],
      },
    );

    expect(timeline.getPartialItemOptions('a').removable).toBe(true);
  });

  it('come from the Item type before the Track', () => {
    const { timeline } = setup(
      { itemTypes: { clip: { options: { resizable: 'none' } } } },
      { tracks: [{ id: 'outer' }, { id: 'inner', parentId: 'outer', itemOptions: { resizable: 'end' } }] },
    );

    expect(timeline.getPartialItemOptions('a').resizable).toBe('none');
  });

  it('come from the type "default" for an Item without a type', () => {
    const { timeline } = setup({ itemTypes: { default: { options: { splittable: false } } } });

    expect([itemOptionsOf(timeline, 'b').splittable, itemOptionsOf(timeline, 'a').splittable]).toEqual([false, true]);
  });

  it('come from the Item before its type', () => {
    const { timeline } = setup(
      { itemTypes: { clip: { options: { movable: false } } } },
      { a: { options: { movable: true } } },
    );

    expect(timeline.getPartialItemOptions('a').movable).toBe(true);
  });

  it('fall back to the next level for an option that is undefined', () => {
    const { timeline } = setup({ itemOptions: { movable: false } }, { a: { options: { movable: undefined } } });

    expect(timeline.getPartialItemOptions('a').movable).toBe(false);
  });

  it('are read from the options of the Timeline as they are at the call', () => {
    const { timeline } = setup();

    timeline.setOptions({ itemOptions: { removable: false } });

    expect(timeline.getPartialItemOptions('a').removable).toBe(false);
  });

  it('throw for an Item that does not exist', () => {
    const { timeline } = setup();

    expect(() => timeline.getPartialItemOptions('gone')).toThrow(unknownItem);
  });
});

describe('an Item that is not movable', () => {
  it('stays where it is, while the other selected Items move', () => {
    const { timeline, spanOf } = setup({}, { a: { options: { movable: false } } });

    timeline.commands.move({ delta: 50 });

    expect([spanOf('a'), spanOf('b')]).toEqual([
      ['inner', 100, 100],
      ['outer', 350, 100],
    ]);
  });

  it('is not part of a Preview of a move', () => {
    const { timeline } = setup({}, { a: { options: { movable: false } } });

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    expect(timeline.state.preview.get()?.ids).toEqual(['b']);
  });

  it('stays where it is in a drag that starts on it, while the other selected Items move', () => {
    const { timeline } = setup({}, { a: { options: { movable: false } } });
    const view = createView(timeline);

    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 10, trackIndex: 0 });

    expect(timeline.state.preview.get()?.ids).toEqual(['b']);
  });

  it('starts no drag when it is the only one that would move', () => {
    const { timeline } = setup({ defaultSelection: { kind: 'item', ids: [] } }, { a: { options: { movable: false } } });
    const view = createView(timeline);

    expect(view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 10, trackIndex: 0 })).toBe(false);
  });

  it('is not grabbed with keys', () => {
    const { timeline } = setup(
      { defaultSelection: { kind: 'item', ids: ['a'] } },
      { a: { options: { movable: false } } },
    );
    timeline.commands.focus({ id: 'a' });

    expect(timeline.commands.grab({})).toBe(false);
  });
});

describe('an Item that cannot change its Track', () => {
  it('moves in time only, while the other selected Items change their Track', () => {
    const { timeline, spanOf } = setup(
      {},
      { a: { options: { trackChangeable: false } }, tracks: [{ id: 'outer' }, { id: 'inner' }, { id: 'below' }] },
    );

    timeline.commands.move({ delta: 50, trackDelta: 1 });

    expect([spanOf('a'), spanOf('b')]).toEqual([
      ['inner', 150, 100],
      ['inner', 350, 100],
    ]);
  });

  it('does not stop the others at the last Track, where it is', () => {
    const { timeline, spanOf } = setup(
      {},
      { a: { options: { trackChangeable: false } }, tracks: [{ id: 'outer' }, { id: 'inner' }] },
    );

    timeline.commands.move({ trackDelta: 1 });

    expect(spanOf('b')).toEqual(['inner', 300, 100]);
  });

  it('stays on its Track in the Preview of a move', () => {
    const { timeline } = setup(
      {},
      { a: { options: { trackChangeable: false } }, tracks: [{ id: 'outer' }, { id: 'inner' }, { id: 'below' }] },
    );

    showChange(timeline, { kind: 'move', delta: 0, trackDelta: 1 });

    expect(timeline.state.preview.get()?.items.get('a')?.trackId).toBe('inner');
  });
});

describe('an Item that can neither move nor change its Track', () => {
  it('does not keep the other selected Items from changing their Track', () => {
    const { timeline, spanOf } = setup(
      {},
      {
        a: { options: { movable: false, trackChangeable: false } },
        tracks: [{ id: 'outer' }, { id: 'inner' }, { id: 'below' }],
      },
    );

    timeline.commands.move({ trackDelta: 1 });

    expect(spanOf('b')).toEqual(['inner', 300, 100]);
  });
});

describe('the resizable option', () => {
  it('leaves an Item out of a resize when it is "none"', () => {
    const { timeline, spanOf } = setup({}, { a: { options: { resizable: 'none' } } });

    timeline.commands.resize({ edge: 'end', delta: 50 });

    expect([spanOf('a'), spanOf('b')]).toEqual([
      ['inner', 100, 100],
      ['outer', 300, 150],
    ]);
  });

  it('allows only the end with "end"', () => {
    const { timeline, spanOf } = setup({}, { a: { options: { resizable: 'end' } } });

    timeline.commands.resize({ edge: 'start', delta: 10 });
    timeline.commands.resize({ edge: 'end', delta: 20 });

    expect(spanOf('a')).toEqual(['inner', 100, 120]);
  });

  it('allows only the start with "start"', () => {
    const { timeline, spanOf } = setup({}, { a: { options: { resizable: 'start' } } });

    timeline.commands.resize({ edge: 'end', delta: 20 });
    timeline.commands.resize({ edge: 'start', delta: 10 });

    expect(spanOf('a')).toEqual(['inner', 110, 90]);
  });

  it('keeps a drag on an edge that cannot be resized from starting', () => {
    const { timeline } = setup(
      { defaultSelection: { kind: 'item', ids: [] } },
      { a: { options: { resizable: 'end' } } },
    );
    const view = createView(timeline);

    expect(
      view.input({ type: 'dragStart', target: { kind: 'itemEdge', id: 'a', edge: 'start' }, x: 10, trackIndex: 0 }),
    ).toBe(false);
  });
});

describe('an Item that is not splittable', () => {
  it('stays whole, while the other selected Items are cut', () => {
    const { timeline, spanOf } = setup({}, { a: { options: { splittable: false }, start: 300 } });

    timeline.commands.split({ at: 350 });

    expect([spanOf('a'), spanOf('b')]).toEqual([
      ['inner', 300, 100],
      ['outer', 300, 50],
    ]);
  });
});

describe('an Item that is not removable', () => {
  it('stays, while the other selected Items are removed', () => {
    const { timeline } = setup({}, { a: { options: { removable: false } } });

    timeline.commands.remove();

    expect([...timeline.state.items.get().keys()]).toEqual(['a']);
  });

  it('stays selected, while the removed Items leave the Selection', () => {
    const { timeline } = setup({}, { a: { options: { removable: false } } });

    timeline.commands.remove();

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });

  it('stays when the Delete key removes the selected Items', () => {
    const { timeline } = setup({}, { a: { options: { removable: false } } });
    timeline.commands.focus({ id: 'b' });

    createView(timeline).input({ type: 'key', key: 'Delete', shift: false, alt: false, mod: false, repeat: false });

    expect([...timeline.state.items.get().keys()]).toEqual(['a']);
  });
});

describe('an Item that is not selectable', () => {
  it('takes no edit when it became not selectable while it was selected', () => {
    const { timeline, spanOf } = setup();
    timeline.transact(tx => tx.updateItem('a', { options: { selectable: false } }));

    timeline.commands.move({ delta: 50 });
    timeline.commands.remove();

    expect([spanOf('a'), timeline.getItem('b')]).toEqual([['inner', 100, 100], undefined]);
  });

  it('is left out by the select Command', () => {
    const { timeline } = setup({}, { a: { options: { selectable: false } } });

    timeline.commands.select({ ids: ['a', 'b'] });

    expect(timeline.state.selection.get().ids).toEqual(['b']);
  });

  it('is left out by selectAll', () => {
    const { timeline } = setup(
      { defaultSelection: { kind: 'item', ids: [] } },
      { a: { options: { selectable: false } } },
    );

    timeline.commands.selectAll();

    expect(timeline.state.selection.get().ids).toEqual(['b']);
  });

  it('is not toggled into the Selection', () => {
    const { timeline } = setup(
      { defaultSelection: { kind: 'item', ids: [] } },
      { a: { options: { selectable: false } } },
    );
    timeline.commands.focus({ id: 'a' });

    timeline.commands.toggleSelection();

    expect(timeline.state.selection.get().ids).toEqual([]);
  });

  it('gets the Focus from focusNext, and the Selection is empty', () => {
    const { timeline } = setup(
      { defaultSelection: { kind: 'item', ids: ['b'] } },
      { a: { options: { selectable: false } }, tracks: [{ id: 'outer' }, { id: 'inner' }] },
    );
    timeline.commands.focus({ id: 'b' });

    timeline.commands.focusNext({ direction: 'down' });

    expect([timeline.state.focus.get()?.id, timeline.state.selection.get().ids]).toEqual(['a', []]);
  });
});

describe('the onSplit hook of an Item type', () => {
  it('changes the other fields of the two parts', () => {
    const { timeline } = setup({
      createId: () => 'a-right',
      itemTypes: {
        clip: {
          onSplit: (item, at) => [{ label: `${item.id} until ${at}` }, { label: `${item.id} from ${at}` }],
        },
      },
    });

    timeline.commands.split({ at: 150 });
    const parts = ['a', 'a-right'].map(id => {
      const item = timeline.getItem(id);
      return [item?.id, item?.start, item?.duration, item?.label];
    });

    expect(parts).toEqual([
      ['a', 100, 50, 'a until 150'],
      ['a-right', 150, 50, 'a from 150'],
    ]);
  });
});

describe('options that change during a drag', () => {
  /** A drag of `a` by 50 px at 1 px per time unit, with `a` and `b` selected. Snapping is off. */
  function dragging(tracks?: Track[]) {
    const { timeline } = setup({ plugins: editorPreset({ snapping: false }) }, tracks ? { tracks } : {});
    const view = createView(timeline, { defaultViewport: { zoom: 1 } });
    view.setWidth(1000);
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 1 });
    view.input({ type: 'dragMove', x: 200, trackIndex: 1 });
    return { timeline, view };
  }

  it('leave an Item where it is in the Preview once they keep it from moving', () => {
    const { timeline } = dragging();

    timeline.transact(tx => tx.updateItem('a', { options: { movable: false } }));

    expect([
      timeline.state.preview.get()?.items.get('a')?.start,
      timeline.state.preview.get()?.items.get('b')?.start,
    ]).toEqual([100, 350]);
  });

  it('keep the commit from moving it, also when they come from its Track', () => {
    const { timeline, view } = dragging();

    timeline.transact(tx => tx.updateTrack('inner', { itemOptions: { movable: false } }));
    view.input({ type: 'dragEnd', cancelled: false });

    expect([timeline.getItem('a')?.start, timeline.getItem('b')?.start]).toEqual([100, 350]);
  });
});
