import { createTimeline, createView, type ListOption, type Transaction } from '@timelined/core';
import { type Constraint, durationConstraint } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';
import { showChange } from './fixtures/preview';

const invalid = expect.objectContaining({ code: 'invalid-argument' });

/** `a` and `b` are 100 long, `c` 300, and `point` is a Point. `a` and `b` are selected. */
function setup(constraints?: ListOption<Constraint>) {
  const timeline = createTimeline({
    plugins: editorPreset(),
    defaultTracks: [{ id: 't1' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 100, duration: 100 },
      { id: 'b', trackId: 't1', start: 500, duration: 100 },
      { id: 'c', trackId: 't1', start: 1000, duration: 300 },
      { id: 'point', trackId: 't1', start: 2000 },
    ],
    defaultSelection: { kind: 'item', ids: ['a', 'b'] },
    lists: { constraints },
  });
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  const spanOf = (id: string) => {
    const item = timeline.getItem(id);
    return [item?.start, item?.duration];
  };
  return { timeline, transactions, spanOf };
}

describe('the resize Command', () => {
  it('moves the end of every selected Item by the delta', () => {
    const { timeline, spanOf } = setup();

    timeline.commands.resize({ edge: 'end', delta: 50 });

    expect([spanOf('a'), spanOf('b'), spanOf('c')]).toEqual([
      [100, 150],
      [500, 150],
      [1000, 300],
    ]);
  });

  it('moves the start of every selected Item, and the end stays where it is', () => {
    const { timeline, spanOf } = setup();

    timeline.commands.resize({ edge: 'start', delta: -40 });

    expect([spanOf('a'), spanOf('b')]).toEqual([
      [60, 140],
      [460, 140],
    ]);
  });

  it('makes one Transaction', () => {
    const { timeline, transactions } = setup();

    timeline.commands.resize({ edge: 'end', delta: 50 });

    expect(transactions).toHaveLength(1);
  });

  it('leaves a Point alone, and resizes the other selected Items', () => {
    const { timeline, spanOf } = setup();
    timeline.commands.select({ ids: ['a', 'point'] });

    timeline.commands.resize({ edge: 'end', delta: 50 });

    expect([spanOf('a'), spanOf('point')]).toEqual([
      [100, 150],
      [2000, undefined],
    ]);
  });

  it('does nothing and leaves the key to the page when no selected Item has a duration', () => {
    const { timeline, transactions } = setup();
    timeline.commands.select({ ids: ['point'] });

    expect([timeline.commands.resize({ edge: 'end', delta: 50 }), transactions]).toEqual([false, []]);
  });

  it('takes the key also when the Items cannot get shorter', () => {
    const { timeline } = setup();

    expect(timeline.commands.resize({ edge: 'end', delta: -500 })).toBe(true);
  });

  it('ends a Preview of its Items, which it changes', () => {
    const { timeline } = setup();
    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    timeline.commands.resize({ edge: 'end', delta: 10 });

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('throws for a delta that is not finite', () => {
    const { timeline } = setup();

    expect(() => timeline.commands.resize({ edge: 'end', delta: Number.POSITIVE_INFINITY })).toThrow(invalid);
  });
});

describe('the default Constraints for a resize', () => {
  it('keep every Item at least 1 long: the shortest one stops the group', () => {
    const { timeline, spanOf } = setup();
    timeline.commands.select({ ids: ['a', 'c'] });

    timeline.commands.resize({ edge: 'end', delta: -250 });

    expect([spanOf('a'), spanOf('c')]).toEqual([
      [100, 1],
      [1000, 201],
    ]);
  });

  it('keep the start before the end', () => {
    const { timeline, spanOf } = setup();

    timeline.commands.resize({ edge: 'start', delta: 500 });

    expect(spanOf('a')).toEqual([199, 1]);
  });
});

describe('durationConstraint', () => {
  it('keeps every Item at most max long', () => {
    const { timeline, spanOf } = setup([durationConstraint({ max: 120 })]);
    timeline.commands.select({ ids: ['a'] });

    timeline.commands.resize({ edge: 'start', delta: -50 });

    expect(spanOf('a')).toEqual([80, 120]);
  });

  it('keeps every Item at least min long', () => {
    const { timeline, spanOf } = setup([durationConstraint({ min: 80 })]);

    timeline.commands.resize({ edge: 'end', delta: -50 });

    expect(spanOf('a')).toEqual([100, 80]);
  });

  it('does not make an Item that is already too short longer when it shrinks', () => {
    const { timeline, spanOf } = setup([durationConstraint({ min: 200 })]);
    timeline.commands.select({ ids: ['a'] });

    timeline.commands.resize({ edge: 'end', delta: -50 });

    expect(spanOf('a')).toEqual([100, 100]);
  });

  it('leaves a move alone', () => {
    const { timeline, spanOf } = setup([durationConstraint({ max: 10 })]);

    timeline.commands.move({ delta: 50 });

    expect(spanOf('a')).toEqual([150, 100]);
  });

  it('throws for a max that is not a number', () => {
    expect(() => durationConstraint({ max: Number.NaN })).toThrow(invalid);
  });

  it('throws when min is above max', () => {
    expect(() => durationConstraint({ min: 10, max: 5 })).toThrow(invalid);
  });
});

describe('a resize shown as a Preview', () => {
  it('is about the selected Items that have a duration', () => {
    const { timeline } = setup();
    timeline.commands.select({ ids: ['a', 'point'] });

    showChange(timeline, { kind: 'resize', edge: 'end', delta: 50 });

    expect(timeline.state.preview.get()?.ids).toEqual(['a']);
  });

  it('shows each Item resized in the Preview', () => {
    const { timeline } = setup();

    showChange(timeline, { kind: 'resize', edge: 'start', delta: -40 });

    expect(timeline.state.preview.get()?.items.get('a')).toEqual({ id: 'a', trackId: 't1', start: 60, duration: 140 });
  });

  it('is narrowed by the Constraints', () => {
    const { timeline } = setup();

    showChange(timeline, { kind: 'resize', edge: 'end', delta: -500 });

    expect(timeline.state.preview.get()?.items.get('a')?.duration).toBe(1);
  });

  it('commits the resize in one Transaction', () => {
    const { timeline, transactions, spanOf } = setup();
    showChange(timeline, { kind: 'resize', edge: 'end', delta: 50 });

    timeline.commitPreview();

    expect([spanOf('a'), spanOf('b'), transactions.length]).toEqual([[100, 150], [500, 150], 1]);
  });

  it('gives a View the geometry of the Preview', () => {
    const { timeline } = setup();
    const view = createView(timeline, { defaultViewport: { zoom: 1 } });
    view.setWidth(1000);

    showChange(timeline, { kind: 'resize', edge: 'start', delta: -40 });

    expect(view.geometry(timeline.getItem('a') ?? { id: 'missing', start: 0 })).toEqual({ x: 60, width: 140 });
  });
});

describe('a Preview of a resize whose Item changes', () => {
  it('ends, so it never commits a change that the Constraints did not see', () => {
    const { timeline, spanOf } = setup();
    showChange(timeline, { kind: 'resize', edge: 'end', delta: -99 });

    timeline.transact(tx => tx.updateItem('a', { duration: 50 }));

    expect([timeline.state.preview.get(), timeline.commitPreview(), spanOf('a')]).toEqual([null, null, [100, 50]]);
  });

  it('goes on when an owner of controlled Items passes new objects with the same values', () => {
    const items = [{ id: 'a', start: 100, duration: 100 }];
    const timeline = createTimeline({ plugins: editorPreset(), items, defaultSelection: { kind: 'item', ids: ['a'] } });
    showChange(timeline, { kind: 'resize', edge: 'end', delta: 10 });

    timeline.setOptions({ items: items.map(item => ({ ...item })) });

    expect(timeline.state.preview.get()?.items.get('a')?.duration).toBe(110);
  });

  it('goes on, with the new value, when an owner of controlled Items changes another field of one of its Items', () => {
    const items = [{ id: 'a', start: 100, duration: 100 }];
    const timeline = createTimeline({ plugins: editorPreset(), items, defaultSelection: { kind: 'item', ids: ['a'] } });
    showChange(timeline, { kind: 'resize', edge: 'end', delta: 10 });

    timeline.setOptions({ items: items.map(item => ({ ...item, label: 'renamed' })) });

    expect(timeline.state.preview.get()?.items.get('a')).toEqual({
      id: 'a',
      start: 100,
      duration: 110,
      label: 'renamed',
    });
  });

  it('ends when an owner of controlled Items passes a new place for one of its Items', () => {
    const items = [{ id: 'a', start: 100, duration: 100 }];
    const timeline = createTimeline({ plugins: editorPreset(), items, defaultSelection: { kind: 'item', ids: ['a'] } });
    showChange(timeline, { kind: 'resize', edge: 'end', delta: 10 });

    timeline.setOptions({ items: items.map(item => ({ ...item, start: 120 })) });

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('goes on when another Item changes', () => {
    const { timeline } = setup();
    showChange(timeline, { kind: 'resize', edge: 'end', delta: 10 });

    timeline.transact(tx => tx.updateItem('c', { duration: 50 }));

    expect(timeline.state.preview.get()?.items.get('a')?.duration).toBe(110);
  });
});

describe('a Constraint for a resize', () => {
  it('throws when it returns a change of another kind', () => {
    const { timeline } = setup([{ key: 'broken', apply: () => ({ kind: 'move', delta: 0, trackDelta: 0 }) }]);

    expect(() => timeline.commands.resize({ edge: 'end', delta: 10 })).toThrow(invalid);
  });
});

describe('durationConstraint in a group', () => {
  it('stops the group at min when the start edge moves', () => {
    const { timeline, spanOf } = setup([durationConstraint({ min: 40 })]);

    timeline.commands.resize({ edge: 'start', delta: 90 });

    expect(spanOf('a')).toEqual([160, 40]);
  });

  it('keeps every Item as long as it is when one of them is already too short to shrink', () => {
    const { timeline, spanOf } = setup([durationConstraint({ min: 200 })]);
    timeline.commands.select({ ids: ['a', 'c'] });

    timeline.commands.resize({ edge: 'end', delta: -50 });

    expect([spanOf('a'), spanOf('c')]).toEqual([
      [100, 100],
      [1000, 300],
    ]);
  });
});

describe('a drag on an edge of an Item', () => {
  /** At 1 px per time unit, so a px is a time unit. */
  function setupView() {
    const fixture = setup();
    const view = createView(fixture.timeline, { defaultViewport: { zoom: 1 } });
    view.setWidth(2000);
    return { ...fixture, view };
  }

  it('selects the Item and resizes it with the pointer', () => {
    const { timeline, view } = setupView();

    view.input({ type: 'dragStart', target: { kind: 'itemEdge', id: 'c', edge: 'end' }, x: 1300, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 1350, trackIndex: 0 });

    const shown = timeline.state.preview.get();
    expect([shown?.ids, shown?.items.get('c')]).toEqual([
      ['c'],
      { id: 'c', trackId: 't1', start: 1000, duration: 350 },
    ]);
  });

  it('resizes every selected Item when the Item was selected', () => {
    const { timeline, view } = setupView();

    view.input({ type: 'dragStart', target: { kind: 'itemEdge', id: 'a', edge: 'start' }, x: 100, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 80, trackIndex: 0 });

    const shown = timeline.state.preview.get();
    expect([shown?.ids, shown?.items.get('a')]).toEqual([
      ['a', 'b'],
      { id: 'a', trackId: 't1', start: 80, duration: 120 },
    ]);
  });

  it('stays on its Track when the pointer is over another Track', () => {
    const { timeline, view } = setupView();

    view.input({ type: 'dragStart', target: { kind: 'itemEdge', id: 'c', edge: 'end' }, x: 1300, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 1350, trackIndex: 2 });

    expect(timeline.state.preview.get()?.items.get('c')).toEqual({
      id: 'c',
      trackId: 't1',
      start: 1000,
      duration: 350,
    });
  });

  it('commits when it ends', () => {
    const { view, spanOf } = setupView();
    view.input({ type: 'dragStart', target: { kind: 'itemEdge', id: 'c', edge: 'end' }, x: 1300, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 1350, trackIndex: 0 });

    view.input({ type: 'dragEnd', cancelled: false });

    expect(spanOf('c')).toEqual([1000, 350]);
  });

  it('changes nothing when it ends cancelled', () => {
    const { timeline, view, spanOf } = setupView();
    view.input({ type: 'dragStart', target: { kind: 'itemEdge', id: 'c', edge: 'end' }, x: 1300, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 1350, trackIndex: 0 });

    view.input({ type: 'dragEnd', cancelled: true });

    expect([spanOf('c'), timeline.state.preview.get()]).toEqual([[1000, 300], null]);
  });

  it('does not start on the edge of a Point, also when Items with a duration are selected', () => {
    const { timeline, view } = setupView();
    timeline.commands.select({ ids: ['a', 'point'] });

    const started = view.input({
      type: 'dragStart',
      target: { kind: 'itemEdge', id: 'point', edge: 'end' },
      x: 2000,
      trackIndex: 0,
    });

    expect([started, timeline.state.preview.get()]).toEqual([false, null]);
  });

  it('follows a zoom while the pointer stands still', () => {
    const { timeline, view } = setupView();
    view.input({ type: 'dragStart', target: { kind: 'itemEdge', id: 'c', edge: 'end' }, x: 1300, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 1350, trackIndex: 0 });

    // 1350 px is now the time 1080.
    view.zoomBy(1.25, 0);

    expect(timeline.state.preview.get()?.items.get('c')?.duration).toBe(80);
  });

  it('does not start when the Constraints reject it, and leaves a Preview that it did not make alone', () => {
    const { timeline, view } = setupView();
    timeline.setOptions({
      lists: {
        constraints: defaults => [...defaults, { key: 'no-resize', apply: p => (p.kind === 'resize' ? null : p) }],
      },
    });
    showChange(timeline, { kind: 'move', delta: 30, trackDelta: 0 });
    const before = timeline.state.preview.get();

    const started = view.input({
      type: 'dragStart',
      target: { kind: 'itemEdge', id: 'a', edge: 'end' },
      x: 200,
      trackIndex: 0,
    });

    expect([started, timeline.state.preview.get() === before]).toEqual([false, true]);
  });

  it('does not start on the edge of a Point, and leaves a Preview that it did not make alone', () => {
    const { timeline, view } = setupView();
    showChange(timeline, { kind: 'move', delta: 30, trackDelta: 0 });
    const before = timeline.state.preview.get();

    const started = view.input({
      type: 'dragStart',
      target: { kind: 'itemEdge', id: 'point', edge: 'end' },
      x: 0,
      trackIndex: 0,
    });

    expect([started, timeline.state.preview.get() === before]).toEqual([false, true]);
  });

  it('does not start on an Item that is gone', () => {
    const { view } = setupView();

    expect(
      view.input({ type: 'dragStart', target: { kind: 'itemEdge', id: 'gone', edge: 'end' }, x: 0, trackIndex: 0 }),
    ).toBe(false);
  });
});

describe('a click on an edge of an Item', () => {
  it('selects the Item, as a click on the Item does', () => {
    const { timeline } = setup();
    const view = createView(timeline);

    view.input({ type: 'click', target: { kind: 'itemEdge', id: 'c', edge: 'end' }, x: 0 });

    expect([timeline.state.selection.get().ids, timeline.state.focus.get()]).toEqual([
      ['c'],
      { kind: 'item', id: 'c' },
    ]);
  });
});

describe('a drag whose first change is rejected', () => {
  it('does not start on the edge of a Point, which cannot be resized', () => {
    const { timeline } = setup();
    const view = createView(timeline);

    expect(
      view.input({ type: 'dragStart', target: { kind: 'itemEdge', id: 'point', edge: 'end' }, x: 0, trackIndex: 0 }),
    ).toBe(false);
  });

  it('does not start when a Constraint rejects it', () => {
    const { timeline } = setup([{ key: 'reject', apply: () => null }]);
    const view = createView(timeline);

    expect(view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 0, trackIndex: 0 })).toBe(false);
  });
});
