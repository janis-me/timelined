import { describe, expect, it } from 'vitest';
import { atom, computed } from '../reactive';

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

describe('computed', () => {
  it('derives its value from the atoms it reads', () => {
    const count = atom(2);
    const double = computed(() => count.get() * 2);

    expect(double.get()).toBe(4);
  });

  it('calls a subscriber when an atom it reads changes', () => {
    const count = atom(2);
    const double = computed(() => count.get() * 2);
    const seen: number[] = [];
    double.subscribe(value => seen.push(value));

    count.set(5);

    expect(seen).toEqual([10]);
  });

  it('keeps its value object while nothing it reads changed', () => {
    const count = atom(2);
    const list = computed(() => [count.get()]);

    expect(list.get()).toBe(list.get());
  });
});
