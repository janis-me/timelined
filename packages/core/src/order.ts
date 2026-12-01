import { TimelinedError } from './errors';

declare const orderKeyBrand: unique symbol;

/**
 * Where a Track is among its siblings: a key that sorts as text. `orderBetween` makes one, and `orderKey` checks one
 * that was stored, so a plain string is a type error.
 */
export type OrderKey = string & { readonly [orderKeyBrand]: true };

// The digits of a key, in the order of their character codes, so keys compare as plain text.
// biome-ignore lint/security/noSecrets: the alphabet of the keys, not a secret.
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** The digit with this value. */
const digitAt = (value: number): string => DIGITS.charAt(value);

/** The value of the first digit of a key. */
function digitOf(key: string): number {
  // The cast: a key is not empty.
  return DIGITS.indexOf(key[0] as string);
}

/** Digits only, and not ending with the lowest digit, which adds nothing to the value of a key. */
const isKey = (text: string): boolean =>
  text.length > 0 && !text.endsWith(digitAt(0)) && [...text].every(digit => DIGITS.includes(digit));

/** Checks that a stored text is a key, and gives it the type of one. */
export function orderKey(text: string): OrderKey {
  if (!isKey(text)) {
    throw new TimelinedError('invalid-argument', `"${text}" is not an order key.`);
  }
  // The cast: the text was checked.
  return text as OrderKey;
}

/** A key between `low` and `high`, as digits after the point: '' is 0, and `null` is 1. */
function midpoint(low: string, high: string | null): string {
  if (high !== null) {
    // The digits that both have stay, and the key is made of what follows them.
    let same = 0;
    while ((low[same] ?? digitAt(0)) === high[same]) {
      same += 1;
    }
    if (same > 0) {
      return high.slice(0, same) + midpoint(low.slice(same), high.slice(same));
    }
  }
  const lowDigit = low ? digitOf(low) : 0;
  const highDigit = high === null ? DIGITS.length : digitOf(high);
  if (highDigit - lowDigit > 1) {
    return digitAt(Math.round((lowDigit + highDigit) / 2));
  }
  // The first digits are next to each other: the key starts with the higher one when that is not the whole of `high`,
  // or else with the lower one, followed by a key after the rest of `low`.
  if (high !== null && high.length > 1) {
    return high.slice(0, 1);
  }
  return digitAt(lowDigit) + midpoint(low.slice(1), null);
}

/**
 * A key after `key`, for the end of a list. It is one digit up from `key`, not halfway to the limit: a list made by
 * adding at its end grows by one digit every 30 keys, not every 5.
 */
function stepUp(key: string): string {
  const digit = digitOf(key);
  if (digit + 1 < DIGITS.length) {
    return digitAt(digit + 1);
  }
  return key[0] + (key.length > 1 ? stepUp(key.slice(1)) : midpoint('', null));
}

/** A key before `key`, for the start of a list: one digit down from `key`, as `stepUp`. */
function stepDown(key: string): string {
  const digit = digitOf(key);
  if (digit > 1) {
    return digitAt(digit - 1);
  }
  // A key that starts with the lowest digit has more after it, as no key ends with that digit.
  return digitAt(0) + (digit === 0 ? stepDown(key.slice(1)) : midpoint('', null));
}

/** A key after `before` and before `after`. Without one of them, there is no limit on that side. */
export function orderBetween(before?: OrderKey | undefined, after?: OrderKey | undefined): OrderKey {
  if (before === undefined) {
    return orderKey(after === undefined ? midpoint('', null) : stepDown(after));
  }
  if (after === undefined) {
    return orderKey(stepUp(before));
  }
  if (before >= after) {
    throw new TimelinedError('invalid-argument', `The order key "${before}" is not before "${after}".`);
  }
  return orderKey(midpoint(before, after));
}

/** Checks the order key of a Track from outside the Timeline. */
export function checkTrackOrder(track: { order?: string | undefined }): void {
  if (track.order !== undefined) {
    orderKey(track.order);
  }
}

/** The key after the last one of these, for a record that is added after them. */
export function orderAfter(keys: Iterable<OrderKey | undefined>): OrderKey {
  let last: OrderKey | undefined;
  for (const key of keys) {
    if (key !== undefined && (last === undefined || key > last)) {
      last = key;
    }
  }
  return orderBetween(last);
}

/** Tracks in the order of their keys, and after them the ones without a key, in the order they came. */
export function byOrder<TTrack extends { order?: OrderKey | undefined }>(tracks: readonly TTrack[]): TTrack[] {
  return tracks
    .map((track, index) => ({ track, index }))
    .sort((a, b) => {
      const x = a.track.order;
      const y = b.track.order;
      if (x === undefined || y === undefined) {
        return Number(x === undefined) - Number(y === undefined) || a.index - b.index;
      }
      return Number(x > y) - Number(x < y) || a.index - b.index;
    })
    .map(({ track }) => track);
}
