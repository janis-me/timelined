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

const isKey = (text: string): boolean =>
  text.length > 0 && !text.endsWith(DIGITS[0] as string) && [...text].every(digit => DIGITS.includes(digit));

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
    while ((low[same] ?? DIGITS[0]) === high[same]) {
      same += 1;
    }
    if (same > 0) {
      return high.slice(0, same) + midpoint(low.slice(same), high.slice(same));
    }
  }
  const lowDigit = low ? DIGITS.indexOf(low[0] as string) : 0;
  const highDigit = high === null ? DIGITS.length : DIGITS.indexOf(high[0] as string);
  if (highDigit - lowDigit > 1) {
    return DIGITS[Math.round((lowDigit + highDigit) / 2)] as string;
  }
  // The first digits are next to each other: the key starts with the higher one when that is not the whole of `high`,
  // or else with the lower one, followed by a key after the rest of `low`.
  if (high !== null && high.length > 1) {
    return high.slice(0, 1);
  }
  return DIGITS[lowDigit] + midpoint(low.slice(1), null);
}

const digitOf = (key: string): number => DIGITS.indexOf(key[0] as string);

// At an end of a list a key is one digit up or down from the last one, not halfway to the limit: a list made by
// adding at its end grows by one digit every 30 keys, not every 5.

function stepUp(key: string): string {
  const digit = digitOf(key);
  if (digit + 1 < DIGITS.length) {
    return DIGITS[digit + 1] as string;
  }
  return key[0] + (key.length > 1 ? stepUp(key.slice(1)) : midpoint('', null));
}

function stepDown(key: string): string {
  const digit = digitOf(key);
  if (digit > 1) {
    return DIGITS[digit - 1] as string;
  }
  // A key that starts with the lowest digit has more after it, as no key ends with that digit.
  return DIGITS[0] + (digit === 0 ? stepDown(key.slice(1)) : midpoint('', null));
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
