import { createTimeline, createView, type Transaction } from '@timelined/core';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';

const invalid = expect.objectContaining({ code: 'invalid-argument' });

/** Three Tracks, with `a` and `b` on the first and `c` on the second. */
function setup() {
  const timeline = createTimeline({
    plugins: editorPreset(),
    defaultTracks: [{ id: 't1' }, { id: 't2' }, { id: 't3' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 0, duration: 100 },
      { id: 'b', trackId: 't1', start: 500, duration: 100 },
      { id: 'c', trackId: 't2', start: 0, duration: 100 },
    ],
  });
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  const placeOf = (id: string) => {
    const item = timeline.getItem(id);
    return [item?.trackId, item?.start];
  };
  return { timeline, transactions, placeOf };
}

describe('the move Command', () => {
  it('moves the selected Items in time by the delta', () => {
    const { timeline, placeOf } = setup();
    timeline.commands.select({ ids: ['a', 'c'] });

    timeline.commands.move({ delta: 250 });

    expect([placeOf('a'), placeOf('b'), placeOf('c')]).toEqual([
      ['t1', 250],
      ['t1', 500],
      ['t2', 250],
    ]);
  });

  it('moves to earlier times with a negative delta', () => {
    const { timeline, placeOf } = setup();
    timeline.commands.select({ ids: ['b'] });

    timeline.commands.move({ delta: -200 });

    expect(placeOf('b')).toEqual(['t1', 300]);
  });

  it('moves the selected Items down by Tracks with a Track delta', () => {
    const { timeline, placeOf } = setup();
    timeline.commands.select({ ids: ['a', 'c'] });

    timeline.commands.move({ trackDelta: 1 });

    expect([placeOf('a'), placeOf('c')]).toEqual([
      ['t2', 0],
      ['t3', 0],
    ]);
  });

  it('moves in time and between Tracks at once', () => {
    const { timeline, placeOf } = setup();
    timeline.commands.select({ ids: ['c'] });

    timeline.commands.move({ delta: 50, trackDelta: -1 });

    expect(placeOf('c')).toEqual(['t1', 50]);
  });

  it('commits one Transaction for all the Items', () => {
    const { timeline, transactions } = setup();
    timeline.commands.select({ ids: ['a', 'b', 'c'] });

    timeline.commands.move({ delta: 10 });

    expect(transactions.map(transaction => Object.keys(transaction.items.updated))).toEqual([['a', 'b', 'c']]);
  });

  it('commits nothing without a Selection', () => {
    const { timeline, transactions } = setup();

    timeline.commands.move({ delta: 10 });

    expect(transactions).toEqual([]);
  });

  it('commits nothing for a Track delta without a Selection', () => {
    const { timeline, transactions } = setup();

    timeline.commands.move({ trackDelta: 1 });

    expect(transactions).toEqual([]);
  });

  it('moves two selected Items of one Track together', () => {
    const { timeline, placeOf } = setup();
    timeline.commands.select({ ids: ['a', 'b'] });

    timeline.commands.move({ trackDelta: 2 });

    expect([placeOf('a'), placeOf('b')]).toEqual([
      ['t3', 0],
      ['t3', 500],
    ]);
  });

  it('commits nothing for a delta of 0', () => {
    const { timeline, transactions } = setup();
    timeline.commands.select({ ids: ['a'] });

    timeline.commands.move({ delta: 0, trackDelta: 0 });

    expect(transactions).toEqual([]);
  });

  it('stops the whole group at the last Track', () => {
    const { timeline, placeOf } = setup();
    timeline.commands.select({ ids: ['a', 'c'] });

    timeline.commands.move({ trackDelta: 2 });

    expect([placeOf('a'), placeOf('c')]).toEqual([
      ['t2', 0],
      ['t3', 0],
    ]);
  });

  it('stops the whole group at the first Track', () => {
    const { timeline, placeOf } = setup();
    timeline.commands.select({ ids: ['a', 'c'] });

    timeline.commands.move({ trackDelta: -1 });

    expect([placeOf('a'), placeOf('c')]).toEqual([
      ['t1', 0],
      ['t2', 0],
    ]);
  });

  it('still moves in time when the group cannot change Tracks', () => {
    const { timeline, placeOf } = setup();
    timeline.commands.select({ ids: ['a'] });

    timeline.commands.move({ delta: 40, trackDelta: -1 });

    expect(placeOf('a')).toEqual(['t1', 40]);
  });

  it('skips the Tracks that a collapsed Track hides', () => {
    const timeline = createTimeline({
      plugins: editorPreset(),
      defaultTracks: [{ id: 'group', collapsed: true }, { id: 'inside', parentId: 'group' }, { id: 'after' }],
      defaultItems: [{ id: 'a', trackId: 'group', start: 0 }],
      defaultSelection: { kind: 'item', ids: ['a'] },
    });

    timeline.commands.move({ trackDelta: 1 });

    expect(timeline.getItem('a')?.trackId).toBe('after');
  });

  it('keeps the Tracks when a selected Item is on a Track that is not visible', () => {
    const timeline = createTimeline({
      plugins: editorPreset(),
      defaultTracks: [{ id: 'group', collapsed: true }, { id: 'inside', parentId: 'group' }, { id: 'after' }],
      defaultItems: [
        { id: 'a', trackId: 'group', start: 0 },
        { id: 'hidden', trackId: 'inside', start: 0 },
      ],
      defaultSelection: { kind: 'item', ids: ['a', 'hidden'] },
    });

    timeline.commands.move({ delta: 5, trackDelta: 1 });

    expect(timeline.state.items.get().get('a')).toEqual({ id: 'a', trackId: 'group', start: 5 });
    expect(timeline.getItem('hidden')).toEqual({ id: 'hidden', trackId: 'inside', start: 5 });
  });

  it('keeps an Item without a Track without one in a Timeline without Tracks', () => {
    const timeline = createTimeline({
      plugins: editorPreset(),
      defaultItems: [{ id: 'a', start: 0 }],
      defaultSelection: { kind: 'item', ids: ['a'] },
    });

    timeline.commands.move({ delta: 5, trackDelta: 1 });

    expect(timeline.getItem('a')).toEqual({ id: 'a', start: 5 });
  });

  it('keeps the Selection', () => {
    const { timeline } = setup();
    timeline.commands.select({ ids: ['a', 'c'] });

    timeline.commands.move({ delta: 10, trackDelta: 1 });

    expect(timeline.state.selection.get().ids).toEqual(['a', 'c']);
  });

  it.for([Number.NaN, Number.POSITIVE_INFINITY])('throws for a delta of %s', delta => {
    const { timeline } = setup();
    timeline.commands.select({ ids: ['a'] });

    expect(() => timeline.commands.move({ delta })).toThrow(invalid);
  });

  it.for([Number.NaN, 0.5, Number.POSITIVE_INFINITY])('throws for a Track delta of %s', trackDelta => {
    const { timeline } = setup();
    timeline.commands.select({ ids: ['a'] });

    expect(() => timeline.commands.move({ trackDelta })).toThrow(invalid);
  });
});

describe('the default Bindings for a move', () => {
  const press = { shift: false, alt: true, mod: false, repeat: false };

  it('move the selected Items one Track down with Alt and ArrowDown', () => {
    const { timeline, placeOf } = setup();
    const view = createView(timeline);
    timeline.commands.select({ ids: ['a'] });

    view.input({ type: 'key', key: 'ArrowDown', ...press });

    expect(placeOf('a')).toEqual(['t2', 0]);
  });

  it('move the selected Items one Track up with Alt and ArrowUp', () => {
    const { timeline, placeOf } = setup();
    const view = createView(timeline);
    timeline.commands.select({ ids: ['c'] });

    view.input({ type: 'key', key: 'ArrowUp', ...press });

    expect(placeOf('c')).toEqual(['t1', 0]);
  });

  it('take the key when the selected Items are in the last Track already', () => {
    const { timeline } = setup();
    const view = createView(timeline);
    timeline.commands.select({ ids: ['c'] });
    timeline.commands.move({ trackDelta: 1 });

    expect(view.input({ type: 'key', key: 'ArrowDown', ...press })).toBe(true);
  });

  it('leave the key to the page without a Selection', () => {
    const view = createView(setup().timeline);

    expect(view.input({ type: 'key', key: 'ArrowDown', ...press })).toBe(false);
  });
});
