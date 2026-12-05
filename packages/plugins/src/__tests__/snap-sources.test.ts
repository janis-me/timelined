import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it } from 'vitest';
import { itemsSnap, snapped } from '../snap-sources';

describe('snapped', () => {
  it('leaves a change without Items as it is, with no snap', () => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 100, duration: 100 }] });
    const view = createView(timeline);

    const result = snapped([itemsSnap()], { kind: 'move', delta: 98, trackDelta: 0 }, 8, { timeline, view, items: [] });

    expect(result).toEqual({ change: { kind: 'move', delta: 98, trackDelta: 0 }, snap: null });
  });
});
