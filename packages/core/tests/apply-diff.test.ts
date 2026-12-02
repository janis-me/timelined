import { applyDiffToArray, createTimeline, type Item, type RecordsDiff, type TransactionWriter } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const a: Item = { id: 'a', start: 0, duration: 1000 };
const b: Item = { id: 'b', start: 2000, duration: 1000 };
const c: Item = { id: 'c', start: 5000 };
const d: Item = { id: 'd', start: 6000 };
const moved: Item = { id: 'a', start: 500, duration: 1000 };

/** The diff of the Items that `write` produces on a Timeline that holds `items`. */
function diffOf(items: Item[], write: (tx: TransactionWriter) => void): RecordsDiff<Item> {
  const transaction = createTimeline<Item>({ defaultItems: items }).transact(write);
  if (!transaction) {
    throw new Error('The Transaction changed nothing');
  }
  return transaction.items;
}

describe('applyDiffToArray', () => {
  it('appends an added record', () => {
    expect(
      applyDiffToArray(
        [a],
        diffOf([a], tx => tx.addItem(c)),
      ),
    ).toEqual([a, c]);
  });

  it('puts an updated record at the place of the old one', () => {
    expect(
      applyDiffToArray(
        [a, b],
        diffOf([a, b], tx => tx.updateItem('a', { start: 500 })),
      ),
    ).toEqual([moved, b]);
  });

  it('leaves out a removed record', () => {
    expect(
      applyDiffToArray(
        [a, b],
        diffOf([a, b], tx => tx.removeItem('a')),
      ),
    ).toEqual([b]);
  });

  it('applies two diffs that were made from the same base, one after the other', () => {
    const first = diffOf([a], tx => tx.addItem(c));
    const second = diffOf([a], tx => tx.addItem(d));

    expect(applyDiffToArray(applyDiffToArray([a], first), second)).toEqual([a, c, d]);
  });

  it('does not add a record for an update whose record is not in the array', () => {
    expect(
      applyDiffToArray(
        [b],
        diffOf([a, b], tx => tx.updateItem('a', { start: 500 })),
      ),
    ).toEqual([b]);
  });

  it('replaces a record that has the id of an added one, so no id is in the result twice', () => {
    const other: Item = { id: 'c', start: 9000 };

    expect(
      applyDiffToArray(
        [a, other],
        diffOf([a], tx => tx.addItem(c)),
      ),
    ).toEqual([a, c]);
  });

  it('appends several added records in the order they were added', () => {
    const diff = diffOf([a], tx => {
      tx.addItem(d);
      tx.addItem(c);
    });

    expect(applyDiffToArray([a], diff)).toEqual([a, d, c]);
  });

  it('keeps a record whose id is the name of a member of Object', () => {
    const named: Item = { id: 'constructor', start: 0 };

    expect(
      applyDiffToArray(
        [named],
        diffOf([named], tx => tx.addItem(c)),
      ),
    ).toEqual([named, c]);
  });

  it('does not change the array it gets', () => {
    const items = Object.freeze([a, b]);

    expect(
      applyDiffToArray(
        items,
        diffOf([a, b], tx => tx.removeItem('a')),
      ),
    ).toEqual([b]);
  });
});
