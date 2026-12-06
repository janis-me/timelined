import { type Clock, createClock, createTimeline, createView, frames } from '@timelined/core';
import { playbackPlugin } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  // Also fakes `performance.now`, which the Clock reads.
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('now', () => {
  it('is the time of the Clock in the unit of the TimeModel, which is milliseconds without one', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    timeline.commands.play();

    vi.advanceTimersByTime(1500);

    expect(timeline.now()).toBe(1500);
  });

  it('is in frames with the frames TimeModel', () => {
    const timeline = createTimeline({ plugins: editorPreset(), timeModel: frames({ fps: 30 }) });
    timeline.commands.play();

    vi.advanceTimersByTime(1500);

    expect(timeline.now()).toBe(45);
  });

  it('reads the Clock of the options', () => {
    const clock: Clock = {
      now: () => 3,
      playing: false,
      play: () => undefined,
      pause: () => undefined,
      seek: () => undefined,
      subscribe: () => () => undefined,
    };

    expect(createTimeline({ plugins: editorPreset(), clock }).now()).toBe(3000);
  });
});

describe('the seek Command', () => {
  it('moves the Clock to the time', () => {
    const timeline = createTimeline({ plugins: editorPreset() });

    timeline.commands.seek({ time: 2000 });

    expect(timeline.now()).toBe(2000);
  });

  it('takes the time in the unit of the TimeModel', () => {
    const timeline = createTimeline({ plugins: editorPreset(), timeModel: frames({ fps: 30 }) });

    timeline.commands.seek({ time: 45 });

    expect(timeline.now()).toBe(45);
  });

  it('updates the time of the state', () => {
    const timeline = createTimeline({ plugins: editorPreset() });

    timeline.commands.seek({ time: 2000 });

    expect(timeline.state.time.get()).toBe(2000);
  });

  it('throws for a time that is not a number', () => {
    const timeline = createTimeline({ plugins: editorPreset() });

    expect(() => timeline.commands.seek({ time: Number.NaN })).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    );
  });
});

describe('now after a seek', () => {
  it('is the time of the seek, also when the seconds of that time have no exact number', () => {
    const timeline = createTimeline({ plugins: editorPreset() });

    timeline.commands.seek({ time: 1001 });

    expect(timeline.now()).toBe(1001);
  });

  it('is the frame of the seek with the frames TimeModel', () => {
    const timeline = createTimeline({ plugins: editorPreset(), timeModel: frames({ fps: 30 }) });

    timeline.commands.seek({ time: 31 });

    expect(timeline.now()).toBe(31);
  });

  it('is before 0 for a seek to a time before 0, when the bounds start at -Infinity', () => {
    const timeline = createTimeline({
      plugins: editorPreset({ playback: playbackPlugin({ bounds: { start: -Infinity } }) }),
    });

    timeline.commands.seek({ time: -500 });

    expect(timeline.now()).toBe(-500);
  });

  it('is before 0 for a seek to a time before 0, when the bounds start at Infinity, which is no bound either', () => {
    const timeline = createTimeline({
      plugins: editorPreset({ playback: playbackPlugin({ bounds: { start: Infinity } }) }),
    });

    timeline.commands.seek({ time: -500 });

    expect(timeline.now()).toBe(-500);
  });

  it('is the time of the seek, when the bounds end at -Infinity, which is no bound', () => {
    const timeline = createTimeline({
      plugins: editorPreset({ playback: playbackPlugin({ bounds: { end: -Infinity } }) }),
    });

    timeline.commands.seek({ time: 5000 });

    expect(timeline.now()).toBe(5000);
  });
});

describe('the play and pause Commands', () => {
  it('start the Clock, which the state shows as playing', () => {
    const timeline = createTimeline({ plugins: editorPreset() });

    timeline.commands.play();

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('stop the Clock again', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    timeline.commands.play();

    timeline.commands.pause();

    expect(timeline.state.playing.get()).toBe(false);
  });
});

describe('the togglePlay Command', () => {
  it('starts a Clock that is not playing', () => {
    const timeline = createTimeline({ plugins: editorPreset() });

    timeline.commands.togglePlay();

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('stops a Clock that is playing', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    timeline.commands.play();

    timeline.commands.togglePlay();

    expect(timeline.state.playing.get()).toBe(false);
  });
});

describe('the time of the state', () => {
  it('is 0 at first', () => {
    expect(createTimeline({ plugins: editorPreset() }).state.time.get()).toBe(0);
  });

  it('follows the Clock ten times a second while it is playing and the Timeline is mounted', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    timeline.mount();
    timeline.commands.play();

    vi.advanceTimersByTime(250);

    expect(timeline.state.time.get()).toBe(200);
  });

  it('runs no timer while the Timeline is not mounted, so a Timeline that is thrown away while playing leaves none', () => {
    const timeline = createTimeline({ plugins: editorPreset() });

    timeline.commands.play();

    expect([vi.getTimerCount(), timeline.state.playing.get()]).toEqual([0, true]);
  });

  it('stops its timer when the Timeline unmounts while playing', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    const unmount = timeline.mount();
    timeline.commands.play();

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('is the time of the Clock when the Timeline mounts while playing, and follows it from then on', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    timeline.commands.play();
    vi.advanceTimersByTime(250);

    timeline.mount();
    const atMount = timeline.state.time.get();
    vi.advanceTimersByTime(100);

    expect([atMount, timeline.state.time.get()]).toEqual([250, 350]);
  });

  it('is the time of the pause after a pause', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    timeline.mount();
    timeline.commands.play();
    vi.advanceTimersByTime(250);

    timeline.commands.pause();

    expect(timeline.state.time.get()).toBe(250);
  });

  it('no longer changes after a pause', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    timeline.mount();
    timeline.commands.play();
    vi.advanceTimersByTime(250);
    timeline.commands.pause();

    vi.advanceTimersByTime(1000);

    expect(timeline.state.time.get()).toBe(250);
  });
});

describe('a pause', () => {
  it('leaves no timer running', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    timeline.mount();
    timeline.commands.play();

    timeline.commands.pause();

    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('a Timeline with a Clock that is already playing', () => {
  it('follows it with the time of its state once mounted', () => {
    const clock = createClock();
    clock.play();
    const timeline = createTimeline({ plugins: editorPreset(), clock });
    timeline.mount();

    vi.advanceTimersByTime(250);

    expect(timeline.state.time.get()).toBe(200);
  });
});

describe('a Clock that the app starts itself', () => {
  it('shows as playing in the state of its Timeline', () => {
    const clock = createClock();
    const timeline = createTimeline({ plugins: editorPreset(), clock });

    clock.play();

    expect(timeline.state.playing.get()).toBe(true);
  });
});

describe('the bounds of the playback Plugin', () => {
  it('keep a seek at time 0 or later without them', () => {
    const timeline = createTimeline({ plugins: editorPreset() });

    timeline.commands.seek({ time: -500 });

    expect(timeline.now()).toBe(0);
  });

  it('keep a seek at their end or before', () => {
    const timeline = createTimeline({ plugins: editorPreset({ playback: playbackPlugin({ bounds: { end: 3000 } }) }) });

    timeline.commands.seek({ time: 5000 });

    expect(timeline.now()).toBe(3000);
  });

  it('keep a seek at their start or later', () => {
    const timeline = createTimeline({
      plugins: editorPreset({ playback: playbackPlugin({ bounds: { start: 1000 } }) }),
    });

    timeline.commands.seek({ time: 500 });

    expect(timeline.now()).toBe(1000);
  });

  it('throw for a start after the end', () => {
    expect(() => playbackPlugin({ bounds: { start: 10, end: 5 } })).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    );
  });

  it('throw for a bound that is not a number', () => {
    expect(() => playbackPlugin({ bounds: { end: Number.NaN } })).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    );
  });
});

/** A View of zoom 1 that shows the times 0 to 1000, with the Item `a` from 100 to 200, on a Timeline that plays. */
function playing(options?: Parameters<typeof playbackPlugin>[0]) {
  const timeline = createTimeline({
    defaultItems: [{ id: 'a', start: 100, duration: 100 }],
    plugins: editorPreset({ playback: playbackPlugin(options) }),
  });
  const view = createView(timeline, { defaultViewport: { zoom: 1 } });
  view.setWidth(1000);
  timeline.commands.play();
  return { timeline, view };
}

describe('a press in a View while the Clock plays', () => {
  it('pauses the Clock on a click', () => {
    const { timeline, view } = playing();

    view.input({ type: 'click', target: { kind: 'empty' }, x: 400 });

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('pauses the Clock when a drag of an Item starts', () => {
    const { timeline, view } = playing();

    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('pauses the Clock where a click on the Ruler moves it', () => {
    const { timeline, view } = playing();
    vi.advanceTimersByTime(300);

    view.input({ type: 'click', target: { kind: 'ruler' }, x: 700 });
    vi.advanceTimersByTime(300);

    expect([timeline.state.playing.get(), timeline.now()]).toEqual([false, 700]);
  });

  it('pauses the Clock also when a Plugin listed after the playback Plugin takes the press', () => {
    const timeline = createTimeline({
      plugins: [...editorPreset(), { name: 'tool', pointerHandlers: [{ click: () => true }] }],
    });
    const view = createView(timeline);
    view.setWidth(1000);
    timeline.commands.play();

    view.input({ type: 'click', target: { kind: 'empty' }, x: 400 });

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('leaves the Clock playing with pauseOnPress false, and a click on the Ruler moves it on from there', () => {
    const { timeline, view } = playing({ pauseOnPress: false });

    view.input({ type: 'click', target: { kind: 'ruler' }, x: 700 });
    vi.advanceTimersByTime(300);

    expect([timeline.state.playing.get(), timeline.now()]).toEqual([true, 1000]);
  });
});
