import { describe, expect, it } from 'vitest';
import { changed } from '../change';

const tracks = [
  { trackId: 't1', level: 1 },
  { trackId: 't2', level: 1 },
];

describe('changed', () => {
  it('changes nothing of a Point for a resize', () => {
    const point = { id: 'p', trackId: 't1', start: 100 };

    expect(changed(tracks, point, { kind: 'resize', edge: 'end', delta: 50 })).toEqual({});
  });

  it('moves an Item on a Track that is not visible in time only', () => {
    const item = { id: 'a', trackId: 'hidden', start: 100, duration: 100 };

    expect(changed(tracks, item, { kind: 'move', delta: 50, trackDelta: 1 })).toEqual({ start: 150 });
  });
});
