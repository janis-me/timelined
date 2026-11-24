import {
  createTimeline,
  createView,
  durationConstraint,
  type TimelineOptions,
  type Transaction,
} from '@timelined/core';
import { describe, expect, it } from 'vitest';

const invalid = expect.objectContaining({ code: 'invalid-argument' });

/** `a` and `b` are 100 long, `c` 300, and `point` is a Point. `a` and `b` are selected. */
function setup(constraints?: TimelineOptions['constraints']) {
  const timeline = createTimeline({
    defaultTracks: [{ id: 't1' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 100, duration: 100 },
      { id: 'b', trackId: 't1', start: 500, duration: 100 },
      { id: 'c', trackId: 't1', start: 1000, duration: 300 },
      { id: 'point', trackId: 't1', start: 2000 },
    ],
    defaultSelection: { kind: 'item', ids: ['a', 'b'] },
    constraints,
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

  it('ends the Gesture in progress', () => {
    const { timeline } = setup();
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    timeline.commands.resize({ edge: 'end', delta: 10 });

    expect(timeline.state.gesture.get()).toBeNull();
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

describe('a resize Gesture', () => {
  it('is about the selected Items that have a duration', () => {
    const { timeline } = setup();
    timeline.commands.select({ ids: ['a', 'point'] });

    timeline.setGesture({ kind: 'resize', edge: 'end', delta: 50 });

    expect(timeline.state.gesture.get()).toEqual({ kind: 'resize', ids: ['a'], edge: 'end', delta: 50 });
  });

  it('shows each Item resized in the Preview', () => {
    const { timeline } = setup();

    timeline.setGesture({ kind: 'resize', edge: 'start', delta: -40 });

    expect(timeline.state.previews.get().get('a')).toEqual({ id: 'a', trackId: 't1', start: 60, duration: 140 });
  });

  it('is narrowed by the Constraints', () => {
    const { timeline } = setup();

    timeline.setGesture({ kind: 'resize', edge: 'end', delta: -500 });

    expect(timeline.state.gesture.get()?.delta).toBe(-99);
  });

  it('commits the resize in one Transaction', () => {
    const { timeline, transactions, spanOf } = setup();
    timeline.setGesture({ kind: 'resize', edge: 'end', delta: 50 });

    timeline.commitGesture();

    expect([spanOf('a'), spanOf('b'), transactions.length]).toEqual([[100, 150], [500, 150], 1]);
  });

  it('gives a View the geometry of the Preview', () => {
    const { timeline } = setup();
    const view = createView(timeline, { defaultViewport: { zoom: 1 } });
    view.setWidth(1000);

    timeline.setGesture({ kind: 'resize', edge: 'start', delta: -40 });

    expect(view.geometry(timeline.getItem('a') ?? { id: 'missing', start: 0 })).toEqual({ x: 60, width: 140 });
  });
});

describe('a resize Gesture whose Item changes', () => {
  it('ends, so it never commits a change that the Constraints did not see', () => {
    const { timeline, spanOf } = setup();
    timeline.setGesture({ kind: 'resize', edge: 'end', delta: -99 });

    timeline.transact(tx => tx.updateItem('a', { duration: 50 }));

    expect([timeline.state.gesture.get(), timeline.commitGesture(), spanOf('a')]).toEqual([null, null, [100, 50]]);
  });

  it('goes on when an owner of controlled Items passes new objects with the same times', () => {
    const items = [{ id: 'a', start: 100, duration: 100 }];
    const timeline = createTimeline({ items, defaultSelection: { kind: 'item', ids: ['a'] } });
    timeline.setGesture({ kind: 'resize', edge: 'end', delta: 10 });

    timeline.setOptions({ items: items.map(item => ({ ...item, label: 'rebuilt' })) });

    expect(timeline.state.gesture.get()?.delta).toBe(10);
  });

  it('goes on when another Item changes', () => {
    const { timeline } = setup();
    timeline.setGesture({ kind: 'resize', edge: 'end', delta: 10 });

    timeline.transact(tx => tx.updateItem('c', { duration: 50 }));

    expect(timeline.state.gesture.get()?.delta).toBe(10);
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
