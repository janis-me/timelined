import { createTimeline } from '@timelined/core';
import { describe, expect, it } from 'vitest';

describe('transact', () => {
  it('commits nothing for putItem with a record equal to the Item there', () => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 100 }] });

    expect(timeline.transact(tx => tx.putItem({ id: 'a', start: 0, duration: 100 }))).toBeNull();
  });
});
