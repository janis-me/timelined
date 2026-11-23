import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it } from 'vitest';

// Three Tracks. The Track of `audio` has no Items.
function timelineWithTracks() {
  return createTimeline({
    defaultTracks: [{ id: 'video' }, { id: 'audio' }, { id: 'music' }],
    defaultItems: [
      { id: 'intro', trackId: 'video', start: 0, duration: 1000 },
      { id: 'scene', trackId: 'video', start: 1000, duration: 2000 },
      { id: 'outro', trackId: 'video', start: 5000, duration: 1000 },
      { id: 'theme', trackId: 'music', start: 0, duration: 1500 },
      { id: 'sting', trackId: 'music', start: 4000, duration: 500 },
    ],
  });
}

function focusedId(timeline: ReturnType<typeof createTimeline>): string | undefined {
  return timeline.state.focus.get()?.id;
}

describe('the Focus', () => {
  it('is on nothing at first', () => {
    expect(timelineWithTracks().state.focus.get()).toBeNull();
  });

  it('is on the Item of the focus Command', () => {
    const timeline = timelineWithTracks();

    timeline.commands.focus({ id: 'scene' });

    expect(timeline.state.focus.get()).toEqual({ kind: 'item', id: 'scene' });
  });

  it('is on nothing after its Item was removed', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'scene' });

    timeline.transact(tx => tx.removeItem('scene'));

    expect(timeline.state.focus.get()).toBeNull();
  });

  it('stays on its Item when another Item is removed', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'scene' });

    timeline.transact(tx => tx.removeItem('intro'));

    expect(focusedId(timeline)).toBe('scene');
  });
});

describe('the focus Command', () => {
  it('throws for an id that is not an Item', () => {
    expect(() => timelineWithTracks().commands.focus({ id: 'missing' })).toThrow(
      expect.objectContaining({ code: 'unknown-item' }),
    );
  });

  it('leaves the Selection as it is', () => {
    const timeline = timelineWithTracks();
    timeline.commands.select({ ids: ['intro'] });

    timeline.commands.focus({ id: 'scene' });

    expect(timeline.state.selection.get().ids).toEqual(['intro']);
  });
});

describe('a click on an Item', () => {
  it('moves the Focus to it', () => {
    const timeline = timelineWithTracks();

    createView(timeline).input({ type: 'click', target: { kind: 'item', id: 'scene' }, x: 0 });

    expect(focusedId(timeline)).toBe('scene');
  });
});

describe('a click on the empty part of a lane', () => {
  it('leaves the Focus where it is', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'scene' });

    createView(timeline).input({ type: 'click', target: { kind: 'empty' }, x: 0 });

    expect(focusedId(timeline)).toBe('scene');
  });
});

describe('focusNext', () => {
  it('goes to the next Item of the Track in time', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'intro' });

    timeline.commands.focusNext({ direction: 'next' });

    expect(focusedId(timeline)).toBe('scene');
  });

  it('goes to the Item before in time', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'scene' });

    timeline.commands.focusNext({ direction: 'previous' });

    expect(focusedId(timeline)).toBe('intro');
  });

  it('stays on the last Item of the Track', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'outro' });

    timeline.commands.focusNext({ direction: 'next' });

    expect(focusedId(timeline)).toBe('outro');
  });

  it('goes down to the Item that is at the same time in the next Track that has Items', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'intro' });

    timeline.commands.focusNext({ direction: 'down' });

    expect(focusedId(timeline)).toBe('theme');
  });

  it('goes down to the Item that starts closest when none is at the same time', () => {
    // `outro` starts at 5000. `sting` starts at 4000 and `theme` at 0.
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'outro' });

    timeline.commands.focusNext({ direction: 'down' });

    expect(focusedId(timeline)).toBe('sting');
  });

  it('goes up over a Track without Items', () => {
    // `theme` is in the third Track, the second has no Items, and `intro` is at the same time in the first.
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'theme' });

    timeline.commands.focusNext({ direction: 'up' });

    expect(focusedId(timeline)).toBe('intro');
  });

  it('stays where it is in the last Track', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'theme' });

    timeline.commands.focusNext({ direction: 'down' });

    expect(focusedId(timeline)).toBe('theme');
  });

  it('goes to the first Item of the first Track that has Items when nothing has the Focus', () => {
    const timeline = timelineWithTracks();

    timeline.commands.focusNext({ direction: 'next' });

    expect(focusedId(timeline)).toBe('intro');
  });

  it('selects the Item it goes to', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'intro' });

    timeline.commands.focusNext({ direction: 'next' });

    expect(timeline.state.selection.get().ids).toEqual(['scene']);
  });

  it('leaves the Selection as it is with select set to false', () => {
    const timeline = timelineWithTracks();
    timeline.commands.select({ ids: ['intro'] });
    timeline.commands.focus({ id: 'intro' });

    timeline.commands.focusNext({ direction: 'next', select: false });

    expect(timeline.state.selection.get().ids).toEqual(['intro']);
  });
});

describe('the visible Items of a Track', () => {
  it('contain the Item with the Focus when it is outside the window', () => {
    const timeline = timelineWithTracks();
    const view = createView(timeline, { defaultViewport: { zoom: 1 }, overscan: 0 });
    view.setWidth(100);

    timeline.commands.focus({ id: 'outro' });

    expect(view.visibleItems('video').get()).toEqual(['intro', 'outro']);
  });

  it('contain the Item with the Focus when its Track is not on screen', () => {
    const timeline = timelineWithTracks();
    const view = createView(timeline);
    view.setWidth(1000);
    view.setTrackOnScreen('video', false);

    timeline.commands.focus({ id: 'scene' });

    expect(view.visibleItems('video').get()).toEqual(['scene']);
  });
});
