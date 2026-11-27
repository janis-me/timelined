import {
  type Constraint,
  type ConstraintContext,
  createTimeline,
  defaultConstraints,
  type Proposal,
  type TimelineOptions,
  tracksConstraint,
} from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

const invalid = expect.objectContaining({ code: 'invalid-argument' });

/** Keeps every Item at a start of 0 or later. */
const notBeforeZero: Constraint = {
  key: 'not-before-zero',
  apply: proposal =>
    proposal.kind === 'split'
      ? proposal
      : { ...proposal, delta: Math.max(proposal.delta, -Math.min(...proposal.items.map(i => i.start))) },
};

const rejectAll: Constraint = { key: 'reject', apply: () => null };

/** Three Tracks, with `a` and `b` on the first and `c` on the second. `a` and `b` are selected. */
function setup(constraints?: TimelineOptions['constraints']) {
  const timeline = createTimeline({
    defaultTracks: [{ id: 't1' }, { id: 't2' }, { id: 't3' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 100, duration: 100 },
      { id: 'b', trackId: 't1', start: 500, duration: 100 },
      { id: 'c', trackId: 't2', start: 100, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a', 'b'] },
    constraints,
  });
  const startOf = (id: string) => timeline.getItem(id)?.start;
  return { timeline, startOf };
}

describe('the default Constraints', () => {
  it('are the Track rule, the duration rule and the bounds of time', () => {
    expect(defaultConstraints.map(constraint => constraint.key)).toEqual(['tracks', 'duration', 'bounds']);
  });
});

describe('a Constraint', () => {
  it('narrows the delta of the move Command', () => {
    const { timeline, startOf } = setup(defaults => [...defaults, notBeforeZero]);

    timeline.commands.move({ delta: -300 });

    expect([startOf('a'), startOf('b')]).toEqual([0, 400]);
  });

  it('gets the selected Items and the change in a Proposal', () => {
    const apply = vi.fn((proposal: Proposal) => proposal);
    const { timeline } = setup([{ key: 'spy', apply }]);

    timeline.commands.move({ delta: 50, trackDelta: 1 });

    expect(apply.mock.calls[0]?.[0]).toEqual({
      kind: 'move',
      items: [timeline.getItem('a'), timeline.getItem('b')].map(item => expect.objectContaining({ id: item?.id })),
      delta: 50,
      trackDelta: 1,
    });
  });

  it('gets the Timeline in its context', () => {
    const apply = vi.fn((proposal: Proposal, _context: ConstraintContext) => proposal);
    const { timeline } = setup([{ key: 'spy', apply }]);

    timeline.commands.move({ delta: 50 });

    expect(apply.mock.calls[0]?.[1]).toEqual({ timeline });
  });

  it('rejects a move with null: nothing changes', () => {
    const { timeline, startOf } = setup([rejectAll]);

    timeline.commands.move({ delta: 50 });

    expect([startOf('a'), startOf('b')]).toEqual([100, 500]);
  });

  it('takes the key of a rejected move, because there was a Selection', () => {
    const { timeline } = setup([rejectAll]);

    expect(timeline.commands.move({ delta: 50 })).toBe(true);
  });

  it('gets the Proposal that the one before it returned', () => {
    const halve: Constraint = {
      key: 'halve',
      apply: proposal => (proposal.kind === 'split' ? proposal : { ...proposal, delta: proposal.delta / 2 }),
    };
    const { timeline, startOf } = setup([notBeforeZero, halve]);

    timeline.commands.move({ delta: -300 });

    expect(startOf('a')).toBe(50);
  });

  it('is not asked after one before it rejected', () => {
    const apply = vi.fn((proposal: Proposal) => proposal);
    const { timeline } = setup([rejectAll, { key: 'spy', apply }]);

    timeline.commands.move({ delta: 50 });

    expect(apply).not.toHaveBeenCalled();
  });

  it('throws when it returns a Track delta that is not a whole number', () => {
    const { timeline } = setup([{ key: 'broken', apply: proposal => ({ ...proposal, trackDelta: 0.5 }) }]);

    expect(() => timeline.commands.move({ trackDelta: 1 })).toThrow(invalid);
  });

  it('throws when it returns a delta that is not finite', () => {
    const { timeline } = setup([{ key: 'broken', apply: proposal => ({ ...proposal, delta: Number.NaN }) }]);

    expect(() => timeline.commands.move({ delta: 1 })).toThrow(invalid);
  });
});

describe('the constraints option', () => {
  it('replaces the defaults with a list', () => {
    const { timeline } = setup([notBeforeZero]);

    expect(timeline.state.config.get().constraints.map(constraint => constraint.key)).toEqual(['not-before-zero']);
  });

  it('keeps the group together without the Track rule: the Items change Track as far as each of them can', () => {
    const { timeline } = setup([notBeforeZero]);
    timeline.commands.select({ ids: ['a', 'c'] });

    timeline.commands.move({ trackDelta: 2 });

    expect([timeline.getItem('a')?.trackId, timeline.getItem('c')?.trackId]).toEqual(['t2', 't3']);
  });

  it('gives a function the defaults', () => {
    const given = vi.fn((defaults: readonly Constraint[]) => defaults);

    setup(given).timeline.commands.move({ delta: 1 });

    expect(given).toHaveBeenCalledWith(defaultConstraints);
  });

  it('calls a function once, and again only for a new function', () => {
    const given = vi.fn((defaults: readonly Constraint[]) => defaults);
    const { timeline } = setup(given);

    timeline.commands.move({ delta: 1 });
    timeline.commands.move({ delta: 1 });

    expect(given).toHaveBeenCalledTimes(1);
  });

  it('can change at runtime', () => {
    const { timeline, startOf } = setup();

    timeline.setOptions({ constraints: defaults => [...defaults, notBeforeZero] });
    timeline.commands.move({ delta: -300 });

    expect(startOf('a')).toBe(0);
  });
});

describe('tracksConstraint', () => {
  it('stops a move at the last Track', () => {
    const { timeline } = setup([tracksConstraint()]);
    timeline.commands.select({ ids: ['a', 'c'] });

    timeline.commands.move({ trackDelta: 5 });

    expect([timeline.getItem('a')?.trackId, timeline.getItem('c')?.trackId]).toEqual(['t2', 't3']);
  });
});

describe('a Gesture', () => {
  it('is narrowed by the Constraints', () => {
    const { timeline } = setup(defaults => [...defaults, notBeforeZero]);

    timeline.setGesture({ kind: 'move', delta: -300, trackDelta: 0 });

    expect(timeline.state.gesture.get()).toEqual({ kind: 'move', ids: ['a', 'b'], delta: -100, trackDelta: 0 });
  });

  it('keeps its last change when a Constraint rejects the next one', () => {
    const rules: { reject: boolean } = { reject: false };
    const { timeline } = setup([{ key: 'switch', apply: proposal => (rules.reject ? null : proposal) }]);
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    rules.reject = true;
    timeline.setGesture({ kind: 'move', delta: 80, trackDelta: 0 });

    expect(timeline.state.gesture.get()?.delta).toBe(50);
  });

  it('does not start when a Constraint rejects its first change', () => {
    const { timeline } = setup([rejectAll]);

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    expect(timeline.state.gesture.get()).toBeNull();
  });

  it('commits the narrowed change', () => {
    const { timeline, startOf } = setup(defaults => [...defaults, notBeforeZero]);
    timeline.setGesture({ kind: 'move', delta: -300, trackDelta: 0 });

    timeline.commitGesture();

    expect([startOf('a'), startOf('b')]).toEqual([0, 400]);
  });
});

describe('a move without the tracks Constraint', () => {
  it('still stops at the last Track, as the Items of a group cannot leave the Tracks', () => {
    const timeline = createTimeline({
      defaultTracks: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      defaultItems: [{ id: 'x', trackId: 'a', start: 0, duration: 10 }],
      defaultSelection: { kind: 'item', ids: ['x'] },
      constraints: defaults => defaults.filter(constraint => constraint.key !== 'tracks'),
    });

    timeline.commands.move({ trackDelta: 5 });

    expect(timeline.getItem('x')?.trackId).toBe('c');
  });
});
