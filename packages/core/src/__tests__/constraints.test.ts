import { describe, expect, it } from 'vitest';
import { limitedTrackDelta } from '../constraints';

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
