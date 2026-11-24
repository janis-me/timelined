import { type AnyItem, createTimeline } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const a = { id: 'a', start: 0, duration: 1000 };
const b = { id: 'b', start: 2000, duration: 1000 };
const c = { id: 'c', start: 5000, duration: 1000, trackId: 'video' };

describe('queryRange', () => {
  it('returns the Items without a Track that overlap the range, in time order', () => {
    const timeline = createTimeline({ defaultItems: [b, a, c] });

    expect(timeline.queryRange(undefined, 500, 2500)).toEqual([a, b]);
  });

  it('returns the Items of the Track that overlap the range', () => {
    const timeline = createTimeline({ defaultItems: [a, b, c] });

    expect(timeline.queryRange('video', 0, 10_000)).toEqual([c]);
  });

  it('contains an Item that a Transaction added', () => {
    const timeline = createTimeline({ defaultItems: [a] });
    timeline.queryRange(undefined, 0, 0);

    timeline.transact(tx => tx.addItem(b));

    expect(timeline.queryRange(undefined, 0, 10_000)).toEqual([a, b]);
  });

  it('has an Item that a Transaction moved at its new time', () => {
    const timeline = createTimeline({ defaultItems: [a, b] });
    timeline.queryRange(undefined, 0, 0);

    timeline.transact(tx => tx.updateItem('a', { start: 4000 }));

    expect(timeline.queryRange(undefined, 3500, 4500)).toEqual([{ id: 'a', start: 4000, duration: 1000 }]);
  });

  it('no longer contains an Item that a Transaction removed', () => {
    const timeline = createTimeline({ defaultItems: [a, b] });
    timeline.queryRange(undefined, 0, 0);

    timeline.transact(tx => tx.removeItem('a'));

    expect(timeline.queryRange(undefined, 0, 10_000)).toEqual([b]);
  });

  it('returns the controlled Items that the owner passed last', () => {
    const timeline = createTimeline<AnyItem>({ items: [a] });
    timeline.queryRange(undefined, 0, 0);

    timeline.setOptions({ items: [b] });

    expect(timeline.queryRange(undefined, 0, 10_000)).toEqual([b]);
  });

  it('does not contain what a Transaction on controlled Items would add', () => {
    const timeline = createTimeline<AnyItem>({ items: [a] });
    timeline.queryRange(undefined, 0, 0);

    timeline.transact(tx => tx.addItem(b));

    expect(timeline.queryRange(undefined, 0, 10_000)).toEqual([a]);
  });

  it('contains an Item that a Transaction added before the first query', () => {
    const timeline = createTimeline({ defaultItems: [a] });

    timeline.transact(tx => tx.addItem(b));

    expect(timeline.queryRange(undefined, 0, 10_000)).toEqual([a, b]);
  });

  it('no longer contains the Items of a Track that a Transaction removed', () => {
    const timeline = createTimeline({ defaultItems: [c], defaultTracks: [{ id: 'video' }] });
    timeline.queryRange('video', 0, 0);

    timeline.transact(tx => tx.removeTrack('video'));

    expect(timeline.queryRange('video', 0, 10_000)).toEqual([]);
  });

  it('has a controlled Item that the owner replaced at its new time', () => {
    const timeline = createTimeline<AnyItem>({ items: [a, b] });
    timeline.queryRange(undefined, 0, 0);
    const moved = { id: 'a', start: 7000, duration: 1000 };

    timeline.setOptions({ items: [moved, b] });

    expect(timeline.queryRange(undefined, 0, 10_000)).toEqual([b, moved]);
  });

  it('no longer contains a controlled Item that the owner left out', () => {
    const timeline = createTimeline<AnyItem>({ items: [a, b] });
    timeline.queryRange(undefined, 0, 0);

    timeline.setOptions({ items: [b] });

    expect(timeline.queryRange(undefined, 0, 10_000)).toEqual([b]);
  });
});
