import { createTimeline } from '@timelined/core';
import { describe, expect, it } from 'vitest';
import { durationConstraint, limitedTrackDelta } from '../constraints';

const tracks = [
  { trackId: 't1', level: 1 },
  { trackId: 't2', level: 1 },
  { trackId: 't3', level: 1 },
];

describe('limitedTrackDelta', () => {
  it('works for a group with more Items than a function call can take arguments', () => {
    const group = Array.from({ length: 300_000 }, (_, index) => ({ id: String(index), trackId: 't1', start: 0 }));

    expect(limitedTrackDelta(tracks, group, 5)).toBe(2);
  });

  it('is 0 for an empty group', () => {
    expect(limitedTrackDelta(tracks, [], 1)).toBe(0);
  });
});

describe('durationConstraint', () => {
  const context = { timeline: createTimeline() };
  const clip = { id: 'clip', start: 0, duration: 100 };
  const point = { id: 'point', start: 50 };

  it('lets a split pass for a Point at the time of the cut', () => {
    const proposal = { kind: 'split' as const, at: 50, items: [point] };

    expect(durationConstraint().apply(proposal, context)).toEqual(proposal);
  });

  it('limits a resize by the Items with a duration only, and not by a Point among them', () => {
    const items = [clip, point];

    expect(durationConstraint().apply({ kind: 'resize', edge: 'end', delta: -200, items }, context)).toEqual({
      kind: 'resize',
      edge: 'end',
      delta: -99,
      items,
    });
  });
});
