import { createTimeline } from '@timelined/core';
import { describe, expect, it } from 'vitest';

describe('createTimeline', () => {
  it('holds the default Items by id', () => {
    const clip = { id: 'a', start: 0, duration: 1000 };
    const marker = { id: 'b', start: 2000 };

    const timeline = createTimeline({ defaultItems: [clip, marker] });

    expect([...timeline.state.items.get().keys()]).toEqual(['a', 'b']);
    expect(timeline.getItem('a')).toBe(clip);
    expect(timeline.getItem('missing')).toBeUndefined();
  });

  it('starts without Items and with an empty Selection of Items', () => {
    const timeline = createTimeline();

    expect(timeline.state.items.get().size).toBe(0);
    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });

  it('starts with the default Selection', () => {
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0 }],
      defaultSelection: { kind: 'item', ids: ['a'] },
    });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });
});
