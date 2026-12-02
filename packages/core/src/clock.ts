import { checkFinite } from './check';
import { atom, batch, type Readable } from './reactive';
import type { TimeModel } from './time-model';

/** The authority on the current time, in seconds. The UI never sets the time: it asks for a seek, and the Clock decides. */
export interface Clock {
  /** Seconds, with fractions. */
  now(): number;
  /** Whether the time passes. */
  readonly playing: boolean;
  /** Lets the time pass from where it is. */
  play(): void;
  /** Stops the time where it is. */
  pause(): void;
  /** Moves the time to `seconds`, and keeps playing if it was. */
  seek(seconds: number): void;
  /** The listener is called for a play, a pause and a seek, and not while time passes. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
}

// Every JavaScript runtime has this, but the core is compiled without the type library that declares it.
declare const performance: { now(): number };

/** A Clock that counts real time. It computes its time when asked, and runs nothing in between. */
export function createClock(): Clock {
  /** The seconds at the last play, pause or seek. */
  let seconds = 0;
  /** The `performance.now()` of the last play or seek while playing, or null while paused. */
  let playingSince: number | null = null;
  const listeners = new Set<() => void>();

  function now(): number {
    return playingSince === null ? seconds : seconds + (performance.now() - playingSince) / 1000;
  }

  function notify(): void {
    for (const listener of [...listeners]) {
      listener();
    }
  }

  return {
    now,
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
      checkFinite('The seconds of a seek', to);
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

// Every JavaScript runtime has these, but the core is compiled without the type library that declares them.
declare function setInterval(handler: () => void, ms: number): unknown;
declare function clearInterval(timer: unknown): void;

/** How often the time of the state follows the Clock while it is playing. */
const TIME_STATE_MS = 100;

/** A Clock as state, in the unit of a TimeModel. */
export interface ClockState {
  /** The current time, updated ten times a second while playing and active. */
  readonly time: Readable<number>;
  /** Whether the Clock is playing. */
  readonly playing: Readable<boolean>;
  /** The exact current time, with fractions. */
  now(): number;
  /** Whether `time` follows the Clock ten times a second while it plays. Only then does a timer run. Off at first. */
  setActive(active: boolean): void;
}

/** The state of a Clock, in the unit of a TimeModel. Its listener on the Clock is never removed. */
export function followClock(clock: Clock, timeModel: TimeModel): ClockState {
  // Seconds and back is not exact: 1001 ms would come back as 1000.9999999999999. A millionth of a unit is.
  const now = (): number => Math.round(timeModel.fromSeconds(clock.now()) * 1e6) / 1e6;
  const time = atom(now());
  const playing = atom(clock.playing);
  let timer: unknown = null;
  let active = false;
  const follow = (): void => {
    const run = active && clock.playing;
    // The timer first, so that a subscriber of the state that throws does not leave it running or missing.
    if (run && timer === null) {
      timer = setInterval(() => time.set(now()), TIME_STATE_MS);
    } else if (!run && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    batch(() => {
      time.set(now());
      playing.set(clock.playing);
    });
  };
  clock.subscribe(follow);
  follow();
  return {
    time,
    playing,
    now,
    setActive(next) {
      active = next;
      follow();
    },
  };
}
