import { TimelinedError } from './errors';
import type { AnyItem } from './records';

function fail(name: string, expected: string, value: unknown): never {
  throw new TimelinedError('invalid-argument', `${name} has to be ${expected}, and is ${String(value)}.`);
}

/** Throws for a number that is not finite. The checks throw an `invalid-argument` TimelinedError with `name` in it. */
export function checkFinite(name: string, value: number): void {
  if (!Number.isFinite(value)) {
    fail(name, 'a finite number', value);
  }
}

/** Throws for a number that is not finite or not above 0. */
export function checkPositive(name: string, value: number): void {
  if (!(Number.isFinite(value) && value > 0)) {
    fail(name, 'a finite number above 0', value);
  }
}

/** Throws for a number that is not finite or below 0. */
export function checkNotNegative(name: string, value: number): void {
  if (!(Number.isFinite(value) && value >= 0)) {
    fail(name, 'a finite number that is not negative', value);
  }
}

/** Throws for a number that is not a whole number above 0. */
export function checkPositiveInteger(name: string, value: number): void {
  if (!(Number.isInteger(value) && value > 0)) {
    fail(name, 'a whole number above 0', value);
  }
}

/** Throws for a number that is not a whole number. */
export function checkInteger(name: string, value: number): void {
  if (!Number.isInteger(value)) {
    fail(name, 'a whole number', value);
  }
}

/** Throws for a number above `limit`, which `limitName` names. */
export function checkAtMost(name: string, value: number, limitName: string, limit: number): void {
  if (value > limit) {
    fail(name, `at most ${limitName} (${limit})`, value);
  }
}

/** Throws for a limit of time that is not a number. An infinity is allowed: it means that there is none. */
export function checkLimit(name: string, value: number): void {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    fail(name, 'a number', value);
  }
}

/** Throws for a number that is not above 0. `Infinity` is allowed: it means no limit. */
export function checkAboveZero(name: string, value: number): void {
  if (!(value > 0)) {
    fail(name, 'a number above 0', value);
  }
}

/** Throws for an Item whose start is not finite, or whose duration is not finite or below 0. */
// The names are only built for a value that fails, because this runs for every Item.
export function checkItem(item: AnyItem): void {
  if (!Number.isFinite(item.start)) {
    fail(`The start of the Item "${item.id}"`, 'a finite number', item.start);
  }
  if (item.duration !== undefined && !(Number.isFinite(item.duration) && item.duration >= 0)) {
    fail(`The duration of the Item "${item.id}"`, 'a finite number that is not negative', item.duration);
  }
}
