import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it } from 'vitest';

function viewWithTwoTracks() {
  const timeline = createTimeline({
    defaultTracks: [{ id: 'video' }, { id: 'audio' }],
    defaultItems: [
      { id: 'clip', start: 0, duration: 1000, trackId: 'video' },
      { id: 'sound', start: 0, duration: 1000, trackId: 'audio' },
    ],
  });
  const view = createView(timeline);
  view.setWidth(1000);
  return view;
}

describe('the visible Items of a Track that is reported as not on screen', () => {
  it('are empty', () => {
    const view = viewWithTwoTracks();

    view.setTrackOnScreen('video', false);

    expect(view.visibleItems('video').get()).toEqual([]);
  });

  it('are its Items again when it is reported as on screen', () => {
    const view = viewWithTwoTracks();
    view.setTrackOnScreen('video', false);

    view.setTrackOnScreen('video', true);

    expect(view.visibleItems('video').get()).toEqual(['clip']);
  });
});

describe('the visible Items of a Track', () => {
  it('are its Items when nothing was reported about it', () => {
    expect(viewWithTwoTracks().visibleItems('video').get()).toEqual(['clip']);
  });

  it('stay the same list when another Track is reported as not on screen', () => {
    const view = viewWithTwoTracks();
    const before = view.visibleItems('audio').get();

    view.setTrackOnScreen('video', false);

    expect(view.visibleItems('audio').get()).toBe(before);
  });
});
