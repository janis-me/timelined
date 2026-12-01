import type { RecordsDiff } from '@timelined/core';

// Without a prototype, as the diffs of a Transaction, so an id such as `toString` is a key like any other.
const byId = <TRecord>(): Record<string, TRecord> => Object.create(null) as Record<string, TRecord>;

/** One diff that does what `first` and then `second` do. */
export function composeDiffs<TRecord>(first: RecordsDiff<TRecord>, second: RecordsDiff<TRecord>): RecordsDiff<TRecord> {
  const added = Object.assign(byId<TRecord>(), first.added);
  const updated = Object.assign(byId<[from: TRecord, to: TRecord]>(), first.updated);
  const removed = Object.assign(byId<TRecord>(), first.removed);
  for (const [id, record] of Object.entries(second.added)) {
    const gone = removed[id];
    if (gone === undefined) {
      added[id] = record;
    } else {
      delete removed[id];
      updated[id] = [gone, record];
    }
  }
  for (const [id, [from, to]] of Object.entries(second.updated)) {
    const earlier = updated[id];
    if (id in added) {
      added[id] = to;
    } else {
      updated[id] = [earlier ? earlier[0] : from, to];
    }
  }
  for (const [id, record] of Object.entries(second.removed)) {
    const earlier = updated[id];
    if (id in added) {
      delete added[id];
    } else if (earlier) {
      delete updated[id];
      removed[id] = earlier[0];
    } else {
      removed[id] = record;
    }
  }
  return { added, updated, removed };
}
