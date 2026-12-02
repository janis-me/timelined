import { createTimeline } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const duplicate = expect.objectContaining({ code: 'duplicate-id' });
const twice = [
  { id: 'a', start: 0, duration: 100 },
  { id: 'a', start: 500, duration: 100 },
];

describe('an array of records with an id twice', () => {
  it('throws as the defaultItems or the items of a new Timeline', () => {
    expect(() => createTimeline({ defaultItems: twice })).toThrow(duplicate);
    expect(() => createTimeline({ items: twice })).toThrow(duplicate);
  });

  it('throws as the defaultTracks or the tracks of a new Timeline', () => {
    const tracks = [{ id: 't' }, { id: 't' }];

    expect(() => createTimeline({ defaultTracks: tracks })).toThrow(duplicate);
    expect(() => createTimeline({ tracks })).toThrow(duplicate);
  });

  it('throws as the items of setOptions, and leaves the Items as they were', () => {
    const timeline = createTimeline({ items: [{ id: 'b', start: 0, duration: 100 }] });

    expect(() => timeline.setOptions({ items: twice })).toThrow(duplicate);
    expect([...timeline.state.items.get().keys()]).toEqual(['b']);
  });

  it('throws as the tracks of setOptions, and leaves the Tracks as they were', () => {
    const timeline = createTimeline({ tracks: [{ id: 't' }] });

    expect(() => timeline.setOptions({ tracks: [{ id: 'u' }, { id: 'u' }] })).toThrow(duplicate);
    expect([...timeline.state.tracks.get().keys()]).toEqual(['t']);
  });
});
