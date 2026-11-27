import { describe, expect, it } from 'vitest';
import { resolveItemOptions } from '../item-options';

describe('resolveItemOptions', () => {
  it('ends at a cycle of parents, after each Track of it once', () => {
    const tracks = new Map([
      ['t1', { id: 't1', parentId: 't2' }],
      ['t2', { id: 't2', parentId: 't1', itemOptions: { movable: false } }],
    ]);

    expect(resolveItemOptions({ id: 'a', trackId: 't1', start: 0 }, tracks, undefined, undefined).movable).toBe(false);
  });

  it('skips a Track that does not exist', () => {
    const options = resolveItemOptions({ id: 'a', trackId: 'gone', start: 0 }, new Map(), { removable: false }, {});

    expect(options.removable).toBe(false);
  });
});
