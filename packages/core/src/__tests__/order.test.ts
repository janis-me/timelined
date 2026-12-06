import { describe, expect, it } from 'vitest';
import { orderBetween, orderKey } from '../order';

const invalid = expect.objectContaining({ code: 'invalid-argument' });

describe('orderBetween', () => {
  it('makes a key after another', () => {
    const first = orderBetween();

    expect(orderBetween(first) > first).toBe(true);
  });

  it('makes a key before another', () => {
    const first = orderBetween();

    expect(orderBetween(undefined, first) < first).toBe(true);
  });

  it('makes a key between two keys, also after many cuts of the same gap', () => {
    let low = orderBetween();
    const high = orderBetween(low);
    for (let cut = 0; cut < 50; cut++) {
      const middle = orderBetween(low, high);
      expect(low < middle && middle < high).toBe(true);
      low = middle;
    }
  });

  it('makes a key for every step of a long list, each after the one before', () => {
    const keys = [orderBetween()];
    for (let step = 0; step < 200; step++) {
      keys.push(orderBetween(keys.at(-1)));
    }

    expect([...keys].sort((x, y) => Number(x > y) - Number(x < y))).toEqual(keys);
  });

  it('keeps keys short for a long list made by adding at either end', () => {
    let first = orderBetween();
    let last = first;
    for (let step = 0; step < 500; step++) {
      last = orderBetween(last);
      first = orderBetween(undefined, first);
    }

    expect([last.length, first.length]).toEqual([17, 17]);
  });

  it('makes a key between any two keys it made, for many random cuts', () => {
    let state = 7;
    const next = () => {
      state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
      return state / 2_147_483_648;
    };
    const keys = [orderBetween()];
    for (let step = 0; step < 2000; step++) {
      const index = Math.floor(next() * (keys.length + 1));
      const key = orderBetween(keys[index - 1], keys[index]);
      expect([keys[index - 1] ?? '', key, keys[index] ?? '~'].join(' < ')).toBe(
        [keys[index - 1] ?? '', key, keys[index] ?? '~'].sort((x, y) => Number(x > y) - Number(x < y)).join(' < '),
      );
      keys.splice(index, 0, key);
    }
  });

  it('makes the first digit of the higher key alone when the first digits are next to each other', () => {
    expect(orderBetween(orderKey('A'), orderKey('B1'))).toBe('B');
  });

  it('throws for two keys in the wrong order', () => {
    const first = orderBetween();

    expect(() => orderBetween(orderBetween(first), first)).toThrow(invalid);
  });
});

describe('orderKey', () => {
  it('takes a key that orderBetween made', () => {
    const key = orderBetween();

    expect(orderKey(key)).toBe(key);
  });

  it('throws for text that is no key', () => {
    expect(() => orderKey('a b')).toThrow(invalid);
  });

  it('throws for an empty key', () => {
    expect(() => orderKey('')).toThrow(invalid);
  });

  it('throws for a key that ends with the lowest digit, which leaves no room before it', () => {
    expect(() => orderKey('a0')).toThrow(invalid);
  });
});
