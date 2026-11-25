import type { AnyItem } from './records';

// Browsers and Node have it, but the core is compiled without the type library that declares it.
declare const crypto: { getRandomValues<TArray extends Uint8Array>(array: TArray): TArray };

/** What `createId` is asked for: the id of a new Item, with the Item it is made from, or of a Transaction. */
export type CreateIdContext<TItem extends AnyItem = AnyItem> =
  | { kind: 'item'; source: TItem }
  | { kind: 'transaction' };

/** A random UUID of version 4. From `getRandomValues`, because browsers have `randomUUID` only on secure pages. */
export function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // The version and the variant of RFC 9562.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
