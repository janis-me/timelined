import { describe, expect, it } from 'vitest';
import { createRangeIndex } from '../range-index';
import type { Item } from '../records';

function ids(items: Item[]): string[] {
  return items.map(item => item.id);
}

function indexOf(items: Item[]) {
  const index = createRangeIndex<Item>();
  index.reset(items);
  return index;
}

const none = { added: {}, updated: {}, removed: {} };

describe('a query of the range index', () => {
  it('returns the Items of the Track that overlap the range, in time order', () => {
    const index = indexOf([
      { id: 'late', start: 500, duration: 100 },
      { id: 'early', start: 100, duration: 100 },
      { id: 'after', start: 2000, duration: 100 },
    ]);

    expect(ids(index.query(undefined, 0, 1000))).toEqual(['early', 'late']);
  });

  it('leaves out the Items of other Tracks', () => {
    const index = indexOf([
      { id: 'video', start: 0, duration: 100, trackId: 'video' },
      { id: 'audio', start: 0, duration: 100, trackId: 'audio' },
    ]);

    expect(ids(index.query('video', 0, 1000))).toEqual(['video']);
  });

  it('contains an Item that ends at the start of the range', () => {
    expect(ids(indexOf([{ id: 'a', start: 0, duration: 100 }]).query(undefined, 100, 200))).toEqual(['a']);
  });

  it('contains an Item that starts at the end of the range', () => {
    expect(ids(indexOf([{ id: 'a', start: 200, duration: 100 }]).query(undefined, 100, 200))).toEqual(['a']);
  });

  it('leaves out an Item that ends before the range', () => {
    expect(ids(indexOf([{ id: 'a', start: 0, duration: 99 }]).query(undefined, 100, 200))).toEqual([]);
  });

  it('contains a Point inside the range', () => {
    expect(ids(indexOf([{ id: 'point', start: 150 }]).query(undefined, 100, 200))).toEqual(['point']);
  });

  it('puts Items with the same start in the order of their ids', () => {
    const index = indexOf([
      { id: 'b', start: 100, duration: 10 },
      { id: 'a', start: 100, duration: 10 },
    ]);

    expect(ids(index.query(undefined, 0, 1000))).toEqual(['a', 'b']);
  });

  it('contains an Item that is much longer than the others and starts long before the range', () => {
    const short = Array.from({ length: 100 }, (_, n) => ({ id: `short-${n}`, start: n * 10, duration: 5 }));
    const index = indexOf([...short, { id: 'long', start: -100_000, duration: 200_000 }]);

    expect(ids(index.query(undefined, 2000, 3000))).toEqual(['long']);
  });

  it('puts an Item that is much longer than the others at its place in time order', () => {
    const short = Array.from({ length: 100 }, (_, n) => ({ id: `short-${n}`, start: n * 10, duration: 5 }));
    const index = indexOf([...short, { id: 'long', start: 985, duration: 200_000 }]);

    expect(ids(index.query(undefined, 980, 1000))).toEqual(['short-98', 'long', 'short-99']);
  });
});

describe('the range index after a diff', () => {
  it('contains an added Item', () => {
    const index = indexOf([]);
    index.query(undefined, 0, 0);

    index.apply({ ...none, added: { a: { id: 'a', start: 100, duration: 100 } } }, []);

    expect(ids(index.query(undefined, 0, 1000))).toEqual(['a']);
  });

  it('no longer contains a removed Item', () => {
    const a = { id: 'a', start: 100, duration: 100 };
    const index = indexOf([a]);
    index.query(undefined, 0, 0);

    index.apply({ ...none, removed: { a } }, []);

    expect(ids(index.query(undefined, 0, 1000))).toEqual([]);
  });

  it('has an updated Item at its new time', () => {
    const a = { id: 'a', start: 100, duration: 100 };
    const index = indexOf([a]);
    index.query(undefined, 0, 0);

    index.apply({ ...none, updated: { a: [a, { ...a, start: 5000 }] } }, []);

    expect(ids(index.query(undefined, 0, 1000))).toEqual([]);
    expect(ids(index.query(undefined, 5000, 6000))).toEqual(['a']);
  });

  it('has an updated Item in its new Track', () => {
    const a = { id: 'a', start: 100, duration: 100 };
    const index = indexOf([a]);
    index.query(undefined, 0, 0);

    index.apply({ ...none, updated: { a: [a, { ...a, trackId: 'video' }] } }, []);

    expect(ids(index.query('video', 0, 1000))).toEqual(['a']);
  });

  it('contains an Item that was added before the first query', () => {
    const index = indexOf([]);

    index.apply({ ...none, added: { a: { id: 'a', start: 100, duration: 100 } } }, []);

    expect(ids(index.query(undefined, 0, 1000))).toEqual(['a']);
  });
});

// A Track of 100 short Items, so an Item of 200,000 time units is kept apart from them.
describe('the range index with an Item that is much longer than the others', () => {
  const short = Array.from({ length: 100 }, (_, n) => ({ id: `short-${n}`, start: n * 10, duration: 5 }));
  const long = { id: 'long', start: -100_000, duration: 200_000 };

  function indexWithLong() {
    const index = indexOf([...short, long]);
    index.query(undefined, 0, 0);
    return index;
  }

  it('no longer contains it after it was removed', () => {
    const index = indexWithLong();

    index.apply({ ...none, removed: { long } }, []);

    expect(ids(index.query(undefined, 2000, 3000))).toEqual([]);
  });

  it('has it at its new time after it became short', () => {
    const index = indexWithLong();

    index.apply({ ...none, updated: { long: [long, { id: 'long', start: 2500, duration: 5 }] } }, []);

    expect(ids(index.query(undefined, 2000, 3000))).toEqual(['long']);
  });

  it('contains a short Item that became as long', () => {
    const index = indexWithLong();
    const from = short[0] as Item;

    index.apply({ ...none, updated: { 'short-0': [from, { ...from, duration: 200_000 }] } }, []);

    expect(ids(index.query(undefined, 2000, 3000))).toEqual(['long', 'short-0']);
  });
});

/** Numbers that look random and are the same in every run. */
function randomNumbers(seed: number): (below: number) => number {
  let state = seed;
  return below => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % below;
  };
}

// The expected value is computed, because the index is defined by it: the Items that a filter over all Items finds.
// The Tracks start small and grow to many times their size, with Items that move between them.
describe('the range index after 4000 random changes to three Tracks', () => {
  const random = randomNumbers(42);
  const trackIds = [undefined, 'video', 'audio'];
  const item = (id: string): Item => {
    const trackId = trackIds[random(3)];
    return {
      id,
      start: random(100_000),
      // One in ten is a Point, and one in fifty of the others is very long.
      ...(random(10) === 0 ? {} : { duration: random(50) === 0 ? random(80_000) : random(400) }),
      ...(trackId === undefined ? {} : { trackId }),
    };
  };
  const all = new Map(Array.from({ length: 30 }, (_, n) => [`item-${n}`, item(`item-${n}`)]));
  const index = indexOf([...all.values()]);
  index.query(undefined, 0, 0);

  for (let change = 0; change < 4000; change++) {
    const id = `item-${random(1500)}`;
    const from = all.get(id);
    if (!from) {
      const added = item(id);
      all.set(id, added);
      index.apply({ ...none, added: { [id]: added } }, all.values());
    } else if (random(4) === 0) {
      all.delete(id);
      index.apply({ ...none, removed: { [id]: from } }, all.values());
    } else {
      const to = item(id);
      all.set(id, to);
      index.apply({ ...none, updated: { [id]: [from, to] } }, all.values());
    }
  }

  it.for(trackIds)('finds what a filter finds in the Track %s, for 100 random ranges', trackId => {
    for (let query = 0; query < 100; query++) {
      const start = random(100_000);
      const end = start + random(5000);
      const expected = [...all.values()]
        .filter(
          candidate =>
            candidate.trackId === trackId &&
            candidate.start <= end &&
            candidate.start + (candidate.duration ?? 0) >= start,
        )
        .sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1));

      expect(ids(index.query(trackId, start, end))).toEqual(ids(expected));
    }
  });
});

describe('the range index after a diff with more changes than it follows one by one', () => {
  it('contains the Items it was given with the diff', () => {
    const before = Array.from({ length: 300 }, (_, n) => ({ id: `item-${n}`, start: n * 10, duration: 5 }));
    const after = before.map(from => ({ ...from, start: from.start + 5000 }));
    const index = indexOf(before);
    index.query(undefined, 0, 0);
    const updated = Object.fromEntries(before.map((from, n) => [from.id, [from, after[n]] as [Item, Item]]));

    index.apply({ ...none, updated }, after);

    expect(ids(index.query(undefined, 5000, 5010))).toEqual(['item-0', 'item-1']);
  });
});

describe('the range index of a Track that has mostly Points', () => {
  it('finds the Points and the Items with a duration in the range', () => {
    const points = Array.from({ length: 20 }, (_, n) => ({ id: `point-${n}`, start: n * 100 }));
    const index = indexOf([...points, { id: 'clip', start: 150, duration: 1000 }]);

    expect(ids(index.query(undefined, 1050, 1250))).toEqual(['clip', 'point-11', 'point-12']);
  });
});

// The Timeline never sends such a diff, but the index takes any diff that its Items allow.
describe('the range index after a diff about a Track that it has no Items of', () => {
  const a = { id: 'a', start: 100, duration: 100 };

  it('keeps its Items for an Item removed from that Track', () => {
    const index = indexOf([a]);
    index.query(undefined, 0, 0);

    index.apply({ ...none, removed: { b: { id: 'b', trackId: 'video', start: 100, duration: 100 } } }, [a]);

    expect([ids(index.query(undefined, 0, 1000)), ids(index.query('video', 0, 1000))]).toEqual([['a'], []]);
  });

  it('has an Item that was updated from that Track in its new Track', () => {
    const index = indexOf([a]);
    index.query(undefined, 0, 0);
    const b = { id: 'b', trackId: 'video', start: 300, duration: 100 };

    index.apply({ ...none, updated: { b: [b, { ...b, trackId: 'audio' }] } }, [a, { ...b, trackId: 'audio' }]);

    expect([ids(index.query('audio', 0, 1000)), ids(index.query('video', 0, 1000))]).toEqual([['b'], []]);
  });
});
