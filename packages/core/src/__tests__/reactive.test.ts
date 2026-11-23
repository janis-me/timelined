import { describe, expect, it } from 'vitest';
import { atom } from '../reactive';

describe('atom', () => {
  it('returns its current value', () => {
    const count = atom(1);

    count.set(2);

    expect(count.get()).toBe(2);
  });

  it('calls a subscriber with each new value, and not with the current one', () => {
    const count = atom(1);
    const seen: number[] = [];
    count.subscribe(value => seen.push(value));

    count.set(2);
    count.set(3);

    expect(seen).toEqual([2, 3]);
  });

  it('does not call a subscriber when the value is set to itself', () => {
    const count = atom(1);
    const seen: number[] = [];
    count.subscribe(value => seen.push(value));

    count.set(1);

    expect(seen).toEqual([]);
  });

  it('stops calling a subscriber after it unsubscribes', () => {
    const count = atom(1);
    const seen: number[] = [];
    const subscription = count.subscribe(value => seen.push(value));

    subscription.unsubscribe();
    count.set(2);

    expect(seen).toEqual([]);
  });
});
