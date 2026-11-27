import { TimelinedError } from './errors';
import type { AnyItem } from './records';

function fail(name: string, expected: string, value: unknown): never {
  throw new TimelinedError('invalid-argument', `${name} has to be ${expected}, and is ${String(value)}.`);
}

export function checkFinite(name: string, value: number): void {
  if (!Number.isFinite(value)) {
    fail(name, 'a finite number', value);
  }
}

export function checkPositive(name: string, value: number): void {
  if (!(Number.isFinite(value) && value > 0)) {
    fail(name, 'a finite number above 0', value);
  }
}

export function checkNotNegative(name: string, value: number): void {
  if (!(Number.isFinite(value) && value >= 0)) {
    fail(name, 'a finite number that is not negative', value);
  }
}

export function checkPositiveInteger(name: string, value: number): void {
  if (!(Number.isInteger(value) && value > 0)) {
    fail(name, 'a whole number above 0', value);
  }
}

export function checkInteger(name: string, value: number): void {
  if (!Number.isInteger(value)) {
    fail(name, 'a whole number', value);
  }
}

export function checkAtMost(name: string, value: number, limitName: string, limit: number): void {
  if (value > limit) {
    fail(name, `at most ${limitName} (${limit})`, value);
  }
}

/** A limit of time: a number, where an infinity means that there is none. */
export function checkLimit(name: string, value: number): void {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    fail(name, 'a number', value);
  }
}

/** `Infinity` is allowed: it means no limit. */
export function checkAboveZero(name: string, value: number): void {
  if (!(value > 0)) {
    fail(name, 'a number above 0', value);
  }
}

// The names are only built for a value that fails, because this runs for every Item.
export function checkItem(item: AnyItem): void {
  if (!Number.isFinite(item.start)) {
    fail(`The start of the Item "${item.id}"`, 'a finite number', item.start);
  }
  if (item.duration !== undefined && !(Number.isFinite(item.duration) && item.duration >= 0)) {
    fail(`The duration of the Item "${item.id}"`, 'a finite number that is not negative', item.duration);
  }
}
