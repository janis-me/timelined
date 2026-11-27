import { createTimeline, createView, type Transaction } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const invalid = expect.objectContaining({ code: 'invalid-argument' });

/** Three Tracks at 1 px per time unit, with `a` and `b` on the first and `c` on the second. `a` is selected. */
function setup() {
  const timeline = createTimeline({
    defaultTracks: [{ id: 't1' }, { id: 't2' }, { id: 't3' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 100, duration: 100 },
      { id: 'b', trackId: 't1', start: 500, duration: 100 },
      { id: 'c', trackId: 't2', start: 100, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
  });
  // Without snapping: these are about the pointer alone.
  const view = createView(timeline, { defaultViewport: { zoom: 1 }, snap: false });
  view.setWidth(1000);
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  const lists = () => ['t1', 't2', 't3'].map(trackId => view.visibleItems(trackId).get());
  return { timeline, view, transactions, lists };
}

describe('setGesture', () => {
  it('makes a Gesture of the selected Items', () => {
    const { timeline } = setup();

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 1 });

    expect(timeline.state.gesture.get()).toEqual({ kind: 'move', ids: ['a'], delta: 50, trackDelta: 1 });
  });

  it('leaves the Items as they are and commits nothing', () => {
    const { timeline, transactions } = setup();

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 1 });

    expect([timeline.getItem('a'), transactions]).toEqual([{ id: 'a', trackId: 't1', start: 100, duration: 100 }, []]);
  });

  it('stops the group at the last Track, as the move Command does', () => {
    const { timeline } = setup();
    timeline.commands.select({ ids: ['a', 'c'] });

    timeline.setGesture({ kind: 'move', delta: 0, trackDelta: 5 });

    expect(timeline.state.gesture.get()).toMatchObject({ trackDelta: 1 });
  });

  it('makes no Gesture without a Selection', () => {
    const { timeline } = setup();
    timeline.commands.clearSelection();

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    expect(timeline.state.gesture.get()).toBeNull();
  });

  it('keeps the Gesture object when nothing about it changes', () => {
    const { timeline } = setup();
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });
    const before = timeline.state.gesture.get();

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    expect(timeline.state.gesture.get()).toBe(before);
  });

  it('throws for a delta of NaN', () => {
    const { timeline } = setup();

    expect(() => timeline.setGesture({ kind: 'move', delta: Number.NaN, trackDelta: 0 })).toThrow(invalid);
  });
});

describe('commitGesture', () => {
  it('moves the Items in one Transaction and ends the Gesture', () => {
    const { timeline, transactions } = setup();
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 1 });

    timeline.commitGesture();

    expect(timeline.getItem('a')).toEqual({ id: 'a', trackId: 't2', start: 150, duration: 100 });
    expect([transactions.length, timeline.state.gesture.get()]).toEqual([1, null]);
  });

  it('ends the Gesture also when it changes nothing', () => {
    const { timeline, transactions } = setup();
    timeline.setGesture({ kind: 'move', delta: 0, trackDelta: 0 });

    timeline.commitGesture();

    expect([transactions, timeline.state.gesture.get()]).toEqual([[], null]);
  });
});

describe('the cancel Command', () => {
  it('ends the Gesture and commits nothing', () => {
    const { timeline, transactions } = setup();
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 1 });

    timeline.commands.cancel();

    expect([timeline.state.gesture.get(), transactions]).toEqual([null, []]);
  });

  it('is bound to Escape', () => {
    const { timeline, view } = setup();
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 1 });

    view.input({ type: 'key', key: 'Escape', shift: false, alt: false, mod: false, repeat: false });

    expect(timeline.state.gesture.get()).toBeNull();
  });
});

describe('Escape', () => {
  it('is not handled without a Gesture, so the page can use it', () => {
    const { view } = setup();

    expect(view.input({ type: 'key', key: 'Escape', shift: false, alt: false, mod: false, repeat: false })).toBe(false);
  });
});

describe('a Gesture', () => {
  it('ends when the Selection changes, so it always shows what a commit would move', () => {
    const { timeline } = setup();
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    timeline.commands.select({ ids: ['a', 'b'] });

    expect(timeline.state.gesture.get()).toBeNull();
  });

  it('ends when one of its Items is removed', () => {
    const { timeline } = setup();
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    timeline.transact(tx => tx.removeItem('a'));

    expect(timeline.state.gesture.get()).toBeNull();
  });
});

describe('the visible Items during a Gesture', () => {
  it('list an Item in the lane of the Track of its Preview', () => {
    const { timeline, lists } = setup();

    timeline.setGesture({ kind: 'move', delta: 0, trackDelta: 2 });

    expect(lists()).toEqual([['b'], ['c'], ['a']]);
  });

  it('list an Item whose Preview is outside the window', () => {
    const { timeline, lists } = setup();

    timeline.setGesture({ kind: 'move', delta: 100_000, trackDelta: 0 });

    // In the order of the Previews: `a` is now after `b`.
    expect(lists()).toEqual([['b', 'a'], ['c'], []]);
  });

  it('are the committed ones again after a cancel', () => {
    const { timeline, lists } = setup();
    timeline.setGesture({ kind: 'move', delta: 0, trackDelta: 2 });

    timeline.commands.cancel();

    expect(lists()).toEqual([['a', 'b'], ['c'], []]);
  });
});

describe('the geometry of an Item during a Gesture', () => {
  it('is that of its Preview', () => {
    const { timeline, view } = setup();

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    expect(view.geometry(timeline.getItem('a') ?? { id: '', start: 0 })).toEqual({ x: 150, width: 100 });
  });

  it('is that of the Item for an Item that is not part of the Gesture', () => {
    const { timeline, view } = setup();

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    expect(view.geometry(timeline.getItem('b') ?? { id: '', start: 0 })).toEqual({ x: 500, width: 100 });
  });
});

describe('a drag', () => {
  it('on an Item moves it by the px of the pointer, in time units', () => {
    const { timeline, view } = setup();

    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 190, trackIndex: 0 });

    expect(timeline.state.gesture.get()).toEqual({ kind: 'move', ids: ['a'], delta: 40, trackDelta: 0 });
  });

  it('moves by the Tracks between the Track it started in and the Track of the pointer', () => {
    const { timeline, view } = setup();

    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 150, trackIndex: 2 });

    expect(timeline.state.gesture.get()).toMatchObject({ trackDelta: 2 });
  });

  it('keeps its Tracks while the pointer is over no Track', () => {
    const { timeline, view } = setup();
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 150, trackIndex: 1 });

    view.input({ type: 'dragMove', x: 160, trackIndex: null });

    expect(timeline.state.gesture.get()).toEqual({ kind: 'move', ids: ['a'], delta: 10, trackDelta: 1 });
  });

  it('moves by whole time units', () => {
    const { timeline, view } = setup();
    view.zoomBy(3);

    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 300, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 310, trackIndex: 0 });

    expect(timeline.state.gesture.get()?.delta).toBe(3);
  });

  it('keeps the time under the pointer when the View pans during it', () => {
    const { timeline, view } = setup();
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });

    view.panBy(200);
    view.input({ type: 'dragMove', x: 150, trackIndex: 0 });

    expect(timeline.state.gesture.get()?.delta).toBe(200);
  });

  it('follows a zoom while the pointer stands still, so the grabbed time stays under it', () => {
    const { timeline, view } = setup();
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 200, trackIndex: 0 });

    view.zoomBy(2, 0);

    expect(timeline.state.gesture.get()?.delta).toBe(-50);
  });

  it('lists the Items of a lane in the order of their Previews during it', () => {
    const { view } = setup();
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });

    view.input({ type: 'dragMove', x: 600, trackIndex: 0 });

    expect(view.visibleItems('t1').get()).toEqual(['b', 'a']);
  });

  it('selects and focuses an Item that was not selected', () => {
    const { timeline, view } = setup();

    view.input({ type: 'dragStart', target: { kind: 'item', id: 'b' }, x: 550, trackIndex: 0 });

    expect([timeline.state.selection.get().ids, timeline.state.focus.get()?.id]).toEqual([['b'], 'b']);
  });

  it('keeps the Selection when it starts on a selected Item, and moves all of it', () => {
    const { timeline, view } = setup();
    timeline.commands.select({ ids: ['a', 'c'] });

    view.input({ type: 'dragStart', target: { kind: 'item', id: 'c' }, x: 150, trackIndex: 1 });

    expect(timeline.state.gesture.get()?.ids).toEqual(['a', 'c']);
  });

  it('commits one Transaction when it ends', () => {
    const { timeline, view, transactions } = setup();
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 190, trackIndex: 1 });

    view.input({ type: 'dragEnd', cancelled: false });

    expect(timeline.getItem('a')).toEqual({ id: 'a', trackId: 't2', start: 140, duration: 100 });
    expect([transactions.length, timeline.state.gesture.get()]).toEqual([1, null]);
  });

  it('commits nothing when it ends cancelled', () => {
    const { timeline, view, transactions } = setup();
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 190, trackIndex: 1 });

    view.input({ type: 'dragEnd', cancelled: true });

    expect([transactions, timeline.state.gesture.get()]).toEqual([[], null]);
  });

  it('commits nothing when it ends where it started', () => {
    const { view, transactions } = setup();
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 190, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 150, trackIndex: 0 });

    view.input({ type: 'dragEnd', cancelled: false });

    expect(transactions).toEqual([]);
  });

  it('does not start on the empty part of a lane', () => {
    const { timeline, view } = setup();

    const started = view.input({ type: 'dragStart', target: { kind: 'empty' }, x: 150, trackIndex: 0 });

    expect([started, timeline.state.gesture.get()]).toEqual([false, null]);
  });

  it('does not start on an Item that is gone', () => {
    const { view } = setup();

    expect(view.input({ type: 'dragStart', target: { kind: 'item', id: 'gone' }, x: 150, trackIndex: 0 })).toBe(false);
  });

  it('is over after the cancel Command: a later move of the pointer does nothing', () => {
    const { timeline, view } = setup();
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });
    timeline.commands.cancel();

    const moved = view.input({ type: 'dragMove', x: 190, trackIndex: 0 });
    view.input({ type: 'dragEnd', cancelled: false });

    expect([moved, timeline.state.gesture.get(), timeline.getItem('a')?.start]).toEqual([false, null, 100]);
  });
});

describe('setGesture with null', () => {
  it('ends the Gesture and commits nothing', () => {
    const { timeline, transactions } = setup();
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 1 });

    timeline.setGesture(null);

    expect([timeline.state.gesture.get(), transactions]).toEqual([null, []]);
  });
});

describe('commitGesture without a Gesture', () => {
  it('returns null', () => {
    expect(setup().timeline.commitGesture()).toBeNull();
  });
});

describe('the Preview', () => {
  it('has each Item of the Gesture as the Gesture would leave it', () => {
    const { timeline } = setup();

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 1 });

    expect([...(timeline.state.preview.get()?.items ?? [])]).toEqual([
      ['a', { id: 'a', trackId: 't2', start: 150, duration: 100 }],
    ]);
  });

  it('is null without a Gesture', () => {
    expect(setup().timeline.state.preview.get()).toBeNull();
  });
});

describe('the move Command during a Gesture', () => {
  it('moves the Items by its own delta and ends the Gesture', () => {
    const { timeline } = setup();
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    timeline.commands.move({ delta: 10 });

    expect([timeline.getItem('a')?.start, timeline.state.gesture.get()]).toEqual([110, null]);
  });
});
