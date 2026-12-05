import { createTimeline, createView } from '@timelined/core';
import { focusPlugin } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';

// Three Tracks. The Track of `audio` has no Items.
function timelineWithTracks() {
  return createTimeline({
    plugins: editorPreset(),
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

describe('a click on an Item that no longer exists', () => {
  it('changes nothing', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'intro' });

    createView(timeline).input({ type: 'click', target: { kind: 'item', id: 'gone' }, x: 0 });

    expect(focusedId(timeline)).toBe('intro');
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

  it('does not take the key when the Focus cannot move, so it goes to the page', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'outro' });

    expect(timeline.commands.focusNext({ direction: 'next' })).toBe(false);
  });

  it('takes the key when the Focus moves', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'intro' });

    expect(timeline.commands.focusNext({ direction: 'next' })).toBe(true);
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

  it('goes down to the Item that covers its start, also when another Item starts closer', () => {
    // `scene` then starts at 1400. `theme` covers that time, from 0 to 1500, and `near` starts closer, at 1600.
    const timeline = timelineWithTracks();
    timeline.transact(tx => tx.addItem({ id: 'near', trackId: 'music', start: 1600, duration: 100 }));
    timeline.transact(tx => tx.updateItem('scene', { start: 1400 }));
    timeline.commands.focus({ id: 'scene' });

    timeline.commands.focusNext({ direction: 'down' });

    expect(focusedId(timeline)).toBe('theme');
  });

  it('stays on the first Item of the Track for the direction previous', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'intro' });

    timeline.commands.focusNext({ direction: 'previous' });

    expect(focusedId(timeline)).toBe('intro');
  });

  it('stays where it is for up or down when its Item is on a Track that is not visible', () => {
    const timeline = timelineWithTracks();
    timeline.transact(tx => tx.addItem({ id: 'lost', trackId: 'missing', start: 0, duration: 100 }));
    timeline.commands.focus({ id: 'lost' });

    timeline.commands.focusNext({ direction: 'down' });

    expect(focusedId(timeline)).toBe('lost');
  });

  it('moves the Focus also with select set to false', () => {
    const timeline = timelineWithTracks();
    timeline.commands.focus({ id: 'intro' });

    timeline.commands.focusNext({ direction: 'next', select: false });

    expect(focusedId(timeline)).toBe('scene');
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

describe('Shift and an arrow key', () => {
  it('move the Focus with the focus Plugin alone, which brings the Command they run', () => {
    const timeline = createTimeline({
      defaultTracks: [{ id: 'video' }],
      defaultItems: [
        { id: 'intro', trackId: 'video', start: 0, duration: 1000 },
        { id: 'scene', trackId: 'video', start: 1000, duration: 1000 },
      ],
      plugins: [focusPlugin()],
    });
    timeline.commands.focus({ id: 'intro' });

    createView(timeline).input({ type: 'key', key: 'ArrowRight', shift: true, alt: false, mod: false, repeat: false });

    expect(focusedId(timeline)).toBe('scene');
  });
});

describe('focusNext through a View', () => {
  it('gives the select Command of the app the View that the key came through', () => {
    const views: unknown[] = [];
    const timeline = createTimeline({
      defaultTracks: [{ id: 'video' }],
      defaultItems: [
        { id: 'intro', trackId: 'video', start: 0, duration: 1000 },
        { id: 'scene', trackId: 'video', start: 1000, duration: 1000 },
      ],
      plugins: [
        ...editorPreset(),
        { name: 'app', commands: { select: { run: ({ view: from }) => void views.push(from) } } },
      ],
    });
    timeline.commands.focus({ id: 'intro' });
    const view = createView(timeline);

    view.input({ type: 'key', key: 'ArrowRight', shift: false, alt: false, mod: false, repeat: false });

    expect(views).toEqual([view]);
  });

  it('gives the selectRange Command of the app the View, with Shift', () => {
    const views: unknown[] = [];
    const timeline = createTimeline({
      defaultTracks: [{ id: 'video' }],
      defaultItems: [
        { id: 'intro', trackId: 'video', start: 0, duration: 1000 },
        { id: 'scene', trackId: 'video', start: 1000, duration: 1000 },
      ],
      plugins: [
        ...editorPreset(),
        { name: 'app', commands: { selectRange: { run: ({ view: from }) => void views.push(from) } } },
      ],
    });
    timeline.commands.focus({ id: 'intro' });
    const view = createView(timeline);

    view.input({ type: 'key', key: 'ArrowRight', shift: true, alt: false, mod: false, repeat: false });

    expect(views).toEqual([view]);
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

describe('the visible Items of a Track with two Items that start together', () => {
  it('keep the order of their ids when one of them is there only because it has the Focus', () => {
    // The window starts at 50, after the end of `a`.
    const timeline = createTimeline({
      plugins: editorPreset(),
      defaultItems: [
        { id: 'b', start: 0, duration: 100 },
        { id: 'a', start: 0, duration: 10 },
      ],
    });
    const view = createView(timeline, { defaultViewport: { start: 50, zoom: 1 }, overscan: 0 });
    view.setWidth(100);

    timeline.commands.focus({ id: 'a' });

    expect(view.visibleItems(undefined).get()).toEqual(['a', 'b']);
  });
});
