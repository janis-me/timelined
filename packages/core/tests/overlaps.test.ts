import { createTimeline, type Item } from '@timelined/core';
import { describe, expect, it } from 'vitest';

/** `a` from 0 to 100 and `b` from 50 to 150 overlap on `t1`. `c` from 150 to 250 touches `b`. `d` is on `t2`. */
function setup(extra: Item[] = []) {
  return createTimeline({
    defaultTracks: [{ id: 't1' }, { id: 't2' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 0, duration: 100 },
      { id: 'b', trackId: 't1', start: 50, duration: 100 },
      { id: 'c', trackId: 't1', start: 150, duration: 100 },
      { id: 'd', trackId: 't2', start: 0, duration: 300 },
      ...extra,
    ],
  });
}

const overlapping = (timeline: ReturnType<typeof setup>, ids: readonly string[]) =>
  ids.map(id => timeline.isOverlapping(id));

describe('isOverlapping', () => {
  it('is true for a Span that overlaps another on its Track, and false for edges that only touch', () => {
    expect(overlapping(setup(), ['a', 'b', 'c'])).toEqual([true, true, false]);
  });

  it('is false for a Span that overlaps only Items on other Tracks', () => {
    expect(setup().isOverlapping('d')).toBe(false);
  });

  it('is false for a Point and a Span of no duration, which cover no time', () => {
    const timeline = setup([
      { id: 'point', trackId: 't2', start: 100 },
      { id: 'empty', trackId: 't2', start: 100, duration: 0 },
    ]);

    expect(overlapping(timeline, ['point', 'empty', 'd'])).toEqual([false, false, false]);
  });

  it('is false for an id that is no Item', () => {
    expect(setup().isOverlapping('missing')).toBe(false);
  });

  it('follows the Preview: an Item is where the Preview shows it', () => {
    const timeline = setup();

    timeline.setPreview({ ids: ['c'], write: tx => tx.updateItem('c', { start: 120 }) });

    expect(overlapping(timeline, ['b', 'c'])).toEqual([true, true]);
  });

  it('leaves out an Item that the Preview removes, which overlaps nothing itself', () => {
    const timeline = setup();

    timeline.setPreview({ ids: ['b'], write: tx => tx.removeItem('b') });

    expect(overlapping(timeline, ['a', 'b', 'c'])).toEqual([false, false, false]);
  });

  it('is about an Item that only the Preview has, such as a part that a hook adds', () => {
    const timeline = setup();

    timeline.setPreview({
      ids: ['c'],
      write: tx => tx.addItem({ id: 'copy', trackId: 't1', start: 200, duration: 100 }),
    });

    expect(overlapping(timeline, ['copy', 'c'])).toEqual([true, true]);
  });
});
