import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it } from 'vitest';
import { snappingPlugin } from '../snapping';

describe('the drag modifier of snappingPlugin', () => {
  it('leaves the change as it is on a Timeline without snap sources', () => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 100, duration: 100 }] });
    const view = createView(timeline);
    const snap = snappingPlugin().lists?.dragModifiers?.[0];
    const change = { kind: 'move' as const, delta: 3, trackDelta: 0 };

    const result = snap?.modify(change, {
      timeline,
      view,
      items: [{ id: 'a', start: 100, duration: 100 }],
      mod: false,
    });

    expect(result).toEqual({ change: { kind: 'move', delta: 3, trackDelta: 0 } });
  });
});
