import { type Clock, createTimeline, frames } from '@timelined/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('now', () => {
  it('is the time of the Clock in the unit of the TimeModel, which is milliseconds without one', () => {
    const timeline = createTimeline();
    timeline.commands.play();

    vi.advanceTimersByTime(1500);

    expect(timeline.now()).toBe(1500);
  });

  it('is in frames with the frames TimeModel', () => {
    const timeline = createTimeline({ timeModel: frames({ fps: 30 }) });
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

    expect(createTimeline({ clock }).now()).toBe(3000);
  });
});

describe('the seek Command', () => {
  it('moves the Clock to the time', () => {
    const timeline = createTimeline();

    timeline.commands.seek({ time: 2000 });

    expect(timeline.now()).toBe(2000);
  });

  it('takes the time in the unit of the TimeModel', () => {
    const timeline = createTimeline({ timeModel: frames({ fps: 30 }) });

    timeline.commands.seek({ time: 45 });

    expect(timeline.now()).toBe(45);
  });

  it('updates the time of the state', () => {
    const timeline = createTimeline();

    timeline.commands.seek({ time: 2000 });

    expect(timeline.state.time.get()).toBe(2000);
  });

  it('throws for a time that is not a number', () => {
    const timeline = createTimeline();

    expect(() => timeline.commands.seek({ time: Number.NaN })).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    );
  });
});

describe('the play and pause Commands', () => {
  it('start the Clock, which the state shows as playing', () => {
    const timeline = createTimeline();

    timeline.commands.play();

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('stop the Clock again', () => {
    const timeline = createTimeline();
    timeline.commands.play();

    timeline.commands.pause();

    expect(timeline.state.playing.get()).toBe(false);
  });
});

describe('the togglePlay Command', () => {
  it('starts a Clock that is not playing', () => {
    const timeline = createTimeline();

    timeline.commands.togglePlay();

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('stops a Clock that is playing', () => {
    const timeline = createTimeline();
    timeline.commands.play();

    timeline.commands.togglePlay();

    expect(timeline.state.playing.get()).toBe(false);
  });
});

describe('the time of the state', () => {
  it('is 0 at first', () => {
    expect(createTimeline().state.time.get()).toBe(0);
  });

  it('follows the Clock ten times a second while it is playing', () => {
    const timeline = createTimeline();
    timeline.commands.play();

    vi.advanceTimersByTime(250);

    expect(timeline.state.time.get()).toBe(200);
  });

  it('is the time of the pause after a pause', () => {
    const timeline = createTimeline();
    timeline.commands.play();
    vi.advanceTimersByTime(250);

    timeline.commands.pause();

    expect(timeline.state.time.get()).toBe(250);
  });

  it('no longer changes after a pause', () => {
    const timeline = createTimeline();
    timeline.commands.play();
    vi.advanceTimersByTime(250);
    timeline.commands.pause();

    vi.advanceTimersByTime(1000);

    expect(timeline.state.time.get()).toBe(250);
  });
});
