import { type Clock, createClock, createTimeline, frames } from '@timelined/core';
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

  it('is before 0 for a seek to a time before 0', () => {
    const timeline = createTimeline({ plugins: editorPreset() });

    timeline.commands.seek({ time: -500 });

    expect(timeline.now()).toBe(-500);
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
