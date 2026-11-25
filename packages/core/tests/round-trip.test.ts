import { type AnyItem, createTimeline, invertDiff, type Transaction, type TransactionWriter } from '@timelined/core';
import { describe, expect, it } from 'vitest';

/** A small seeded generator, so a failing run can be repeated. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

/** One random edit: an Item added, moved or removed, or a Track added or removed. */
function randomEdit(
  tx: TransactionWriter<AnyItem>,
  next: () => number,
  ids: readonly string[],
  trackIds: readonly string[],
  name: string,
): void {
  const pick = (list: readonly string[]): string => list[Math.floor(next() * list.length)] ?? 't1';
  const choice = next();
  if (choice < 0.3 || ids.length === 0) {
    tx.addItem({ id: `i${name}`, trackId: pick(trackIds), start: Math.floor(next() * 100), duration: 5 });
  } else if (choice < 0.6) {
    tx.updateItem(pick(ids), { start: Math.floor(next() * 100), trackId: pick(trackIds) });
  } else if (choice < 0.75) {
    tx.removeItem(pick(ids));
  } else if (choice < 0.9) {
    tx.addTrack({ id: `t${name}` });
  } else if (trackIds.length > 1) {
    tx.removeTrack(pick(trackIds));
  }
}

/** What a Timeline holds, as plain values: the Items by id, and the Tracks in the order they are shown. */
function snapshot(timeline: ReturnType<typeof createTimeline<AnyItem>>) {
  return {
    items: Object.fromEntries(timeline.state.items.get()),
    rows: timeline.state.visibleTracks.get().map(track => track.trackId),
  };
}

describe('a Transaction and its inverted diff', () => {
  it('leave the document as it was, for many random edits of Items and Tracks', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const next = random(seed);
      const timeline = createTimeline<AnyItem>({
        defaultTracks: [{ id: 't1' }, { id: 't2' }, { id: 't3' }],
        defaultItems: [
          { id: 'a', trackId: 't1', start: 0, duration: 10 },
          { id: 'b', trackId: 't2', start: 20, duration: 10 },
        ],
      });
      const before = snapshot(timeline);
      const done: Transaction[] = [];
      for (let step = 0; step < 20; step++) {
        const ids = [...timeline.state.items.get().keys()];
        const trackIds = [...timeline.state.tracks.get().keys()];
        const transaction = timeline.transact(tx => randomEdit(tx, next, ids, trackIds, `${seed}-${step}`));
        if (transaction) {
          done.push(transaction);
        }
      }

      for (const transaction of done.reverse()) {
        timeline.apply({ items: invertDiff(transaction.items), tracks: invertDiff(transaction.tracks) });
      }

      expect([seed, snapshot(timeline)]).toEqual([seed, before]);
    }
  });
});
