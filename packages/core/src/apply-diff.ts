import type { AnyItem, AnyTrack } from './records';
import type { RecordsDiff, TransactionWriter } from './transaction';

/** The entry of an id, only when the record has it itself, so an id such as `toString` is not read from a prototype. */
function own<TValue>(entries: Record<string, TValue>, id: string): TValue | undefined {
  return Object.hasOwn(entries, id) ? entries[id] : undefined;
}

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
    next.push(own(diff.added, id) ?? own(diff.updated, id)?.[1] ?? record);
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

/** What changed between two sets of records. A record is unchanged when it is the same object. */
export function diffOf<TRecord>(
  from: ReadonlyMap<string, TRecord>,
  to: ReadonlyMap<string, TRecord>,
): RecordsDiff<TRecord> {
  // Without a prototype, so an id such as `__proto__` is a key like any other.
  const diff: RecordsDiff<TRecord> = {
    added: Object.create(null),
    updated: Object.create(null),
    removed: Object.create(null),
  };
  for (const [id, record] of to) {
    const before = from.get(id);
    if (before === undefined) {
      diff.added[id] = record;
    } else if (before !== record) {
      diff.updated[id] = [before, record];
    }
  }
  for (const [id, record] of from) {
    if (!to.has(id)) {
      diff.removed[id] = record;
    }
  }
  return diff;
}

/**
 * A record with the fields that an update changed, from `from` to `to`, written onto it: a field that `to` lacks is
 * removed. The other fields stay as they are now, so a change made in between is kept.
 */
function patched<TRecord extends object>(current: TRecord, from: TRecord, to: TRecord): TRecord {
  const next = new Map(Object.entries(current));
  const before = new Map(Object.entries(from));
  const after = new Map(Object.entries(to));
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    if (before.has(key) !== after.has(key) || before.get(key) !== after.get(key)) {
      if (after.has(key)) {
        next.set(key, after.get(key));
      } else {
        next.delete(key);
      }
    }
  }
  // The cast: a copy of the record with some of its own fields set or removed, as the diff has them.
  return Object.fromEntries(next) as TRecord;
}

/** Puts the added records, and writes each update onto its record as it is now. An update of a record that is gone is skipped. */
function putChanges<TRecord extends object>(
  diff: RecordsDiff<TRecord> | undefined,
  get: (id: string) => TRecord | undefined,
  put: (record: TRecord) => void,
): void {
  for (const record of Object.values(diff?.added ?? {})) {
    put(record);
  }
  for (const [id, [from, to]] of Object.entries(diff?.updated ?? {})) {
    const current = get(id);
    if (current) {
      put(patched(current, from, to));
    }
  }
}

/**
 * Writes the changes of a diff from outside into a Transaction, as `timeline.apply` does. Records are put before any is
 * removed: an Item can go to a Track that comes back, and Items move away from a Track before it is removed.
 */
export function writeDiff<TItem extends AnyItem>(
  tx: TransactionWriter<TItem>,
  diff: { items?: RecordsDiff<TItem> | undefined; tracks?: RecordsDiff<AnyTrack> | undefined },
): void {
  putChanges(
    diff.tracks,
    id => tx.getTrack(id),
    track => tx.putTrack(track),
  );
  putChanges(
    diff.items,
    id => tx.getItem(id),
    item => tx.putItem(item),
  );
  for (const id of Object.keys(diff.items?.removed ?? {})) {
    tx.removeItem(id);
  }
  for (const id of Object.keys(diff.tracks?.removed ?? {})) {
    tx.removeTrack(id);
  }
}
