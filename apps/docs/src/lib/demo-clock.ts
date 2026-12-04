import type { Clock } from '@timelined/react';

/** From `at` on, in seconds of the Clock, the time passes `rate` times as fast as real time. */
export interface RateChange {
  at: number;
  rate: number;
}

/** A Clock of the demos: it changes its speed at given times, and it can loop. */
export interface DemoClock extends Clock {
  /** How fast the time passes at the current time: 1 is real time. */
  rate(): number;
  /** Starts at `start` again when the time reaches `end`, both in seconds. `null` plays on. */
  setLoop(loop: { start: number; end: number } | null): void;
}

/**
 * A Clock as `createClock` of the core, with a speed that changes at the times of `rates` and a loop. The Clock is an
 * interface, so an app brings its own: this one is the playback speed of a player, and the loop of a looped region.
 */
export function createDemoClock(rates: readonly RateChange[] = []): DemoClock {
  const changes = [...rates].sort((a, b) => a.at - b.at);
  /** The seconds at the last play, pause, seek or turn of the loop. */
  let seconds = 0;
  /** The `performance.now()` at `seconds` while playing, or null while paused. */
  let playingSince: number | null = null;
  let loop: { start: number; end: number } | null = null;
  const listeners = new Set<() => void>();

  function rateAt(time: number): number {
    return changes.findLast(change => change.at <= time)?.rate ?? 1;
  }

  /** The next time after `time` where the speed changes or the loop turns, or Infinity. */
  function nextBoundary(time: number): number {
    const change = changes.find(next => next.at > time)?.at ?? Number.POSITIVE_INFINITY;
    return loop && time < loop.end ? Math.min(change, loop.end) : change;
  }

  function now(): number {
    if (playingSince === null) {
      return seconds;
    }
    const at = performance.now();
    let time = seconds;
    let real = (at - playingSince) / 1000;
    for (;;) {
      const rate = rateAt(time);
      const boundary = nextBoundary(time);
      const toBoundary = (boundary - time) / rate;
      if (real < toBoundary) {
        return time + real * rate;
      }
      real -= toBoundary;
      time = loop && boundary === loop.end ? loop.start : boundary;
      // The next call starts here, so a long time away does not add up the turns again.
      seconds = time;
      playingSince = at - real * 1000;
    }
  }

  function notify(): void {
    for (const listener of [...listeners]) {
      listener();
    }
  }

  return {
    now,
    rate: () => rateAt(now()),
    setLoop(next) {
      seconds = now();
      if (playingSince !== null) {
        playingSince = performance.now();
      }
      loop = next && next.end > next.start ? next : null;
    },
    get playing() {
      return playingSince !== null;
    },
    play() {
      if (playingSince === null) {
        playingSince = performance.now();
        notify();
      }
    },
    pause() {
      if (playingSince !== null) {
        seconds = now();
        playingSince = null;
        notify();
      }
    },
    seek(to) {
      seconds = to;
      if (playingSince !== null) {
        playingSince = performance.now();
      }
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
