import { describe, expect, it } from 'vitest';
import { type PartialItemOptions, resolveItemOptions } from '../item-options';

declare module '../item-options' {
  interface ItemOptions {
    locked: boolean;
  }
}

describe('resolveItemOptions', () => {
  it('ends at a cycle of parents, after each Track of it once', () => {
    const tracks = new Map([
      ['t1', { id: 't1', parentId: 't2' }],
      ['t2', { id: 't2', parentId: 't1', itemOptions: { locked: true } }],
    ]);

    expect(resolveItemOptions({ id: 'a', trackId: 't1', start: 0 }, tracks, undefined, undefined).locked).toBe(true);
  });

  it('skips a Track that does not exist', () => {
    const options = resolveItemOptions({ id: 'a', trackId: 'gone', start: 0 }, new Map(), { locked: true }, {});

    expect(options).toEqual({ locked: true });
  });

  it('resolves an option named like a member of every object, such as toString', () => {
    // The cast: a package could name an option so, which the test does not declare for every other test of the core.
    const level = { toString: false } as unknown as PartialItemOptions;

    expect(resolveItemOptions({ id: 'a', start: 0 }, new Map(), level, undefined)).toEqual({ toString: false });
  });
});
