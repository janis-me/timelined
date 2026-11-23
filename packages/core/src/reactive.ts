// The only file that imports the reactive library. Its public surface is `Readable`,
// so the library behind this file can be replaced without a breaking change.
import { createAtom, batch as storeBatch } from '@tanstack/store';

/** State that can be read now and observed for changes. */
export interface Readable<T> {
  get(): T;
  subscribe(listener: (value: T) => void): { unsubscribe(): void };
}

interface Writable<T> extends Readable<T> {
  set(value: T): void;
}

/** Runs `write`, and notifies subscribers only after it, so they see every change of it at once. */
export function batch(write: () => void): void {
  storeBatch(write);
}

/**
 * A value derived from the state that `derive` reads. It updates when that state changes.
 * With `isEqual`, a new value that equals the current one is dropped, so the current object stays.
 */
export function computed<T>(derive: () => T, isEqual?: (current: T, next: T) => boolean): Readable<T> {
  const inner = createAtom(derive, isEqual ? { compare: isEqual } : undefined);
  return {
    get: () => inner.get(),
    subscribe: listener => inner.subscribe(listener),
  };
}

/** A value that changes through `set`. A function cannot be the value: the library would read it as a derivation. */
export function atom<T>(initial: T): Writable<T> {
  const inner = createAtom(initial);
  return {
    get: () => inner.get(),
    set: value => inner.set(() => value),
    subscribe: listener => inner.subscribe(listener),
  };
}
