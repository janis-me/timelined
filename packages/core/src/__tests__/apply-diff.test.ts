import { describe, expect, it } from 'vitest';
import { invertDiff } from '../apply-diff';

describe('invertDiff', () => {
  it('turns added into removed, removed into added, and swaps the two sides of an update', () => {
    const a = { id: 'a', start: 0 };
    const a2 = { id: 'a', start: 5 };
    const b = { id: 'b', start: 1 };
    const c = { id: 'c', start: 2 };

    expect(invertDiff({ added: { b }, updated: { a: [a, a2] }, removed: { c } })).toEqual({
      added: { c },
      updated: { a: [a2, a] },
      removed: { b },
    });
  });
});
