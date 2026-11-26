import { type AnyItem, createTimeline, type Transaction } from '@timelined/core';
import { describe, expect, it } from 'vitest';

/** `a` and `b`, with `a` selected. */
function setup() {
  const timeline = createTimeline<AnyItem>({
    defaultItems: [
      { id: 'a', start: 0, duration: 100 },
      { id: 'b', start: 200, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
  });
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  return { timeline, transactions };
}

describe('the Selection of a Transaction', () => {
  it('is what it was before the Transaction and what it is after, with removed Items left out', () => {
    const { timeline } = setup();

    const transaction = timeline.transact(tx => tx.removeItem('a'));

    expect(transaction?.selection).toEqual({ before: { kind: 'item', ids: ['a'] }, after: { kind: 'item', ids: [] } });
  });

  it('is set by tx.setSelection with the commit, so a listener sees the Items and the Selection together', () => {
    const { timeline } = setup();
    const seen: string[][] = [];
    timeline.on('transaction', () => seen.push([...timeline.state.selection.get().ids]));

    const transaction = timeline.transact(tx => {
      tx.addItem({ id: 'c', start: 400 });
      tx.setSelection({ kind: 'item', ids: ['c'] });
    });

    expect([seen, transaction?.selection.after]).toEqual([[['c']], { kind: 'item', ids: ['c'] }]);
  });

  it('is set by tx.setSelection alone, without a Transaction, as no record changed', () => {
    const { timeline, transactions } = setup();

    const transaction = timeline.transact(tx => tx.setSelection({ kind: 'item', ids: ['b'] }));

    expect([transaction, transactions, timeline.state.selection.get().ids]).toEqual([null, [], ['b']]);
  });

  it('stays as it was when the Transaction is aborted', () => {
    const { timeline } = setup();

    timeline.transact(tx => {
      tx.setSelection({ kind: 'item', ids: ['b'] });
      tx.abort();
    });

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });

  it('can be set by a beforeCommit hook', () => {
    const { timeline } = setup();
    timeline.use({
      name: 'select-added',
      beforeCommit: (tx, { edit }) => tx.setSelection({ kind: 'item', ids: Object.keys(edit.items.added) }),
    });

    timeline.transact(tx => tx.addItem({ id: 'c', start: 400 }));

    expect(timeline.state.selection.get().ids).toEqual(['c']);
  });

  it('is the Selection of the commit, also when a listener of the Items changes it right after', () => {
    const { timeline } = setup();
    timeline.state.items.subscribe(() => timeline.setSelection({ kind: 'item', ids: [] }));

    const transaction = timeline.transact(tx => {
      tx.addItem({ id: 'z', start: 400 });
      tx.setSelection({ kind: 'item', ids: ['z'] });
    });

    expect(transaction?.selection.after).toEqual({ kind: 'item', ids: ['z'] });
  });
});

describe('a Transaction whose createId throws', () => {
  it('changes nothing and is not emitted', () => {
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 100 }],
      createId: () => {
        throw new Error('no id');
      },
    });
    const transactions: Transaction[] = [];
    timeline.on('transaction', transaction => transactions.push(transaction));

    expect(() => timeline.transact(tx => tx.updateItem('a', { start: 50 }))).toThrow('no id');
    expect([timeline.getItem('a')?.start, transactions]).toEqual([0, []]);
  });
});
