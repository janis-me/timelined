import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it } from 'vitest';

describe('the Tracks of a Timeline', () => {
  it('are one implicit Track when there are no Tracks', () => {
    const timeline = createTimeline();

    expect(timeline.state.visibleTracks.get()).toEqual([{ trackId: undefined, level: 1 }]);
  });

  it('are the Tracks in array order', () => {
    const timeline = createTimeline({ defaultTracks: [{ id: 'video' }, { id: 'audio' }] });

    expect(timeline.state.visibleTracks.get()).toEqual([
      { trackId: 'video', level: 1 },
      { trackId: 'audio', level: 1 },
    ]);
  });

  it('put a child Track after its parent, one level deeper', () => {
    const timeline = createTimeline({
      defaultTracks: [
        { id: 'music', parentId: 'audio' },
        { id: 'video' },
        { id: 'audio' },
        { id: 'voice', parentId: 'audio' },
      ],
    });

    expect(timeline.state.visibleTracks.get()).toEqual([
      { trackId: 'video', level: 1 },
      { trackId: 'audio', level: 1 },
      { trackId: 'music', level: 2 },
      { trackId: 'voice', level: 2 },
    ]);
  });

  it('leave out every Track below a collapsed Track', () => {
    const timeline = createTimeline({
      defaultTracks: [
        { id: 'audio', collapsed: true },
        { id: 'music', parentId: 'audio' },
        { id: 'drums', parentId: 'music' },
        { id: 'video' },
      ],
    });

    expect(timeline.state.visibleTracks.get()).toEqual([
      { trackId: 'audio', level: 1 },
      { trackId: 'video', level: 1 },
    ]);
  });

  it('leave out a Track whose parent does not exist', () => {
    const timeline = createTimeline({ defaultTracks: [{ id: 'video' }, { id: 'lost', parentId: 'missing' }] });

    expect(timeline.state.visibleTracks.get()).toEqual([{ trackId: 'video', level: 1 }]);
  });
});

/** A View that is wide enough to show every Item of these tests. */
function wideView(timeline: ReturnType<typeof createTimeline>) {
  const view = createView(timeline);
  view.setWidth(1000);
  return view;
}

describe('the visible Items of a Track', () => {
  const items = [
    { id: 'late', start: 5000, duration: 1000, trackId: 'video' },
    { id: 'sound', start: 0, duration: 1000, trackId: 'audio' },
    { id: 'early', start: 1000, duration: 1000, trackId: 'video' },
    { id: 'loose', start: 0 },
  ];

  it('are the ids of its Items in time order', () => {
    const view = wideView(createTimeline({ defaultItems: items, defaultTracks: [{ id: 'video' }, { id: 'audio' }] }));

    expect(view.visibleItems('video').get()).toEqual(['early', 'late']);
  });

  it('are the Items without a Track for the implicit Track', () => {
    const view = wideView(createTimeline({ defaultItems: items }));

    expect(view.visibleItems(undefined).get()).toEqual(['loose']);
  });

  it('are empty for a Track without Items', () => {
    const view = wideView(createTimeline({ defaultItems: items, defaultTracks: [{ id: 'empty' }] }));

    expect(view.visibleItems('empty').get()).toEqual([]);
  });

  it('are the same Readable each time they are asked for, so a subscriber stays subscribed', () => {
    const view = wideView(createTimeline({ defaultItems: items }));

    expect(view.visibleItems('video')).toBe(view.visibleItems('video'));
  });
});
