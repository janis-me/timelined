import { checkFinite } from './check';

/** The authority on the current time, in seconds. The UI never sets the time: it asks for a seek, and the Clock decides. */
export interface Clock {
  /** Seconds, with fractions. */
  now(): number;
  readonly playing: boolean;
  play(): void;
  pause(): void;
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
