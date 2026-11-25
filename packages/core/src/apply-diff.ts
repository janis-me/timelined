import type { RecordsDiff } from './transaction';

/**
 * The array after the diff: removed records are gone, updated ones are replaced in place and added ones are at the end.
 * Meant for the owner of controlled records, who applies the diff of a Transaction to its own latest array:
 * `setItems(items => applyDiffToArray(items, transaction.items))`.
 */
export function applyDiffToArray<TRecord extends { id: string }>(
  array: readonly TRecord[],
  diff: RecordsDiff<TRecord>,
): TRecord[] {
  const next: TRecord[] = [];
  const kept = new Set<string>();
  for (const record of array) {
    const { id } = record;
    if (Object.hasOwn(diff.removed, id)) {
      continue;
    }
    kept.add(id);
    if (Object.hasOwn(diff.added, id)) {
      next.push(diff.added[id] as TRecord);
    } else if (Object.hasOwn(diff.updated, id)) {
      next.push((diff.updated[id] as [TRecord, TRecord])[1]);
    } else {
      next.push(record);
    }
  }
  for (const [id, record] of Object.entries(diff.added)) {
    if (!kept.has(id)) {
      next.push(record);
    }
  }
  return next;
}

/** The diff that undoes a diff: added records are removed, removed ones are added, and each update goes back. */
export function invertDiff<TRecord>(diff: RecordsDiff<TRecord>): RecordsDiff<TRecord> {
  // Without a prototype, as the diffs of a Transaction, so an id such as `toString` is a key like any other.
  const updated: Record<string, [from: TRecord, to: TRecord]> = Object.create(null);
  for (const [id, [from, to]] of Object.entries(diff.updated)) {
    updated[id] = [to, from];
  }
  return {
    added: Object.assign(Object.create(null), diff.removed),
    updated,
    removed: Object.assign(Object.create(null), diff.added),
  };
}
