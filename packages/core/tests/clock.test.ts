import { createClock } from '@timelined/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a Clock', () => {
  it('is at 0 seconds and not playing at first', () => {
    const clock = createClock();

    expect([clock.now(), clock.playing]).toEqual([0, false]);
  });

  it('stays where it is while it is not playing', () => {
    const clock = createClock();

    vi.advanceTimersByTime(1500);

    expect(clock.now()).toBe(0);
  });

  it('counts the seconds that pass while it is playing', () => {
    const clock = createClock();
    clock.play();

    vi.advanceTimersByTime(1500);

    expect(clock.now()).toBe(1.5);
  });

  it('is playing after play', () => {
    const clock = createClock();

    clock.play();

    expect(clock.playing).toBe(true);
  });

  it('keeps its time after pause', () => {
    const clock = createClock();
    clock.play();
    vi.advanceTimersByTime(1500);

    clock.pause();
    vi.advanceTimersByTime(1000);

    expect(clock.now()).toBe(1.5);
  });

  it('goes on from where it was after another play', () => {
    const clock = createClock();
    clock.play();
    vi.advanceTimersByTime(1500);
    clock.pause();

    clock.play();
    vi.advanceTimersByTime(500);

    expect(clock.now()).toBe(2);
  });

  it('is at the seconds of a seek', () => {
    const clock = createClock();

    clock.seek(10);

    expect(clock.now()).toBe(10);
  });

  it('counts on from the seconds of a seek while it is playing', () => {
    const clock = createClock();
    clock.play();
    vi.advanceTimersByTime(1500);

    clock.seek(10);
    vi.advanceTimersByTime(500);

    expect(clock.now()).toBe(10.5);
  });

  it.for([Number.NaN, Number.POSITIVE_INFINITY])('throws for a seek to %s seconds', seconds => {
    expect(() => createClock().seek(seconds)).toThrow(expect.objectContaining({ code: 'invalid-argument' }));
  });
});

describe('a listener of a Clock', () => {
  it('is called for a play, a pause and a seek', () => {
    const clock = createClock();
    const listener = vi.fn();
    clock.subscribe(listener);

    clock.play();
    clock.pause();
    clock.seek(10);

    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('is not called while time passes', () => {
    const clock = createClock();
    clock.play();
    const listener = vi.fn();
    clock.subscribe(listener);

    vi.advanceTimersByTime(1500);

    expect(listener).not.toHaveBeenCalled();
  });

  it('is not called for a play while playing', () => {
    const clock = createClock();
    clock.play();
    const listener = vi.fn();
    clock.subscribe(listener);

    clock.play();

    expect(listener).not.toHaveBeenCalled();
  });

  it('is not called after the function that subscribe returned ran', () => {
    const clock = createClock();
    const listener = vi.fn();
    const unsubscribe = clock.subscribe(listener);

    unsubscribe();
    clock.play();

    expect(listener).not.toHaveBeenCalled();
  });
});
