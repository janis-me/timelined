import { createTimeline } from '@timelined/core';
import { describe, expect, it } from 'vitest';

// The options of a package on top of the core, as `@timelined/plugins` adds its own.
declare module '@timelined/core' {
  interface ItemOptions {
    locked: boolean;
    color: 'red' | 'blue';
  }
}

describe('getPartialItemOptions', () => {
  it('gives no option that no level sets, as the core has none of its own', () => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 100 }] });

    expect(timeline.getPartialItemOptions('a')).toEqual({});
  });

  it('gives each option from the most specific level that sets it', () => {
    const timeline = createTimeline({
      defaultTracks: [{ id: 't', itemOptions: { color: 'blue' } }],
      defaultItems: [{ id: 'a', trackId: 't', start: 0, duration: 100, options: { locked: true } }],
      itemOptions: { locked: false, color: 'red' },
    });

    expect(timeline.getPartialItemOptions('a')).toEqual({ locked: true, color: 'blue' });
  });

  it('takes the defaults of a Plugin below the options of the Timeline', () => {
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 100 }],
      plugins: [{ name: 'locks', itemOptions: { locked: true, color: 'red' } }],
      itemOptions: { color: 'blue' },
    });

    expect(timeline.getPartialItemOptions('a')).toEqual({ locked: true, color: 'blue' });
  });

  it('keeps the default of a Plugin for an option that the Timeline sets to undefined', () => {
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 100 }],
      plugins: [{ name: 'locks', itemOptions: { locked: true } }],
      itemOptions: { locked: undefined, color: 'blue' },
    });

    expect(timeline.getPartialItemOptions('a')).toEqual({ locked: true, color: 'blue' });
  });
});
