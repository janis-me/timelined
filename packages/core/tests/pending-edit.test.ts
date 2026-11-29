import { type AnyItem, createTimeline, type Transaction, type TransactionWriter } from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

/** `a` from 0 to 100 and `b` from 200 to 300, on the implicit Track. */
function setup() {
  const timeline = createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 100 },
      { id: 'b', start: 200, duration: 100 },
    ],
  });
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  return { timeline, transactions };
}

const moveA =
  (to: number) =>
  (tx: TransactionWriter): void => {
    tx.updateItem('a', { start: to });
  };

describe('setPreview', () => {
  it('shows the Items as its write leaves them, and changes no Item', () => {
    const { timeline, transactions } = setup();

    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    expect([timeline.state.preview.get()?.items.get('a')?.start, timeline.getItem('a')?.start, transactions]).toEqual([
      50,
      0,
      [],
    ]);
  });

  it('keeps what it was given in the Preview', () => {
    const { timeline } = setup();
    const write = moveA(50);

    timeline.setPreview({ ids: ['a'], write, meta: { command: 'move' } });

    const shown = timeline.state.preview.get();
    expect([shown?.ids, shown?.write === write, shown?.meta]).toEqual([['a'], true, { command: 'move' }]);
  });

  it('ends the Preview with null', () => {
    const { timeline } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    timeline.setPreview(null);

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('throws an error of its write to its caller and keeps the Preview before', () => {
    const { timeline } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    expect(() =>
      timeline.setPreview({
        ids: ['a'],
        write: () => {
          throw new Error('write');
        },
      }),
    ).toThrow('write');
    expect(timeline.state.preview.get()?.items.get('a')?.start).toBe(50);
  });
});

describe('commitPreview', () => {
  it('makes one Transaction with the write and the meta of the Preview, and ends the Preview', () => {
    const { timeline, transactions } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(50), meta: { command: 'move' } });

    timeline.commitPreview();

    expect([
      timeline.getItem('a')?.start,
      transactions.map(transaction => transaction.command),
      timeline.state.preview.get(),
    ]).toEqual([50, ['move'], null]);
  });

  it('commits nothing for a Preview that changes nothing', () => {
    const { timeline, transactions } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(0) });

    expect([timeline.commitPreview(), transactions]).toEqual([null, []]);
  });

  it('returns null without a Preview', () => {
    expect(setup().timeline.commitPreview()).toBeNull();
  });

  it('runs the write again on the Items as they are then', () => {
    const write = vi.fn((tx: TransactionWriter) => {
      const a = tx.getItem('a') as AnyItem;
      tx.updateItem('a', { start: a.start + 10 });
    });
    const { timeline } = setup();
    timeline.setPreview({ ids: ['a'], write });

    timeline.commitPreview();

    expect([timeline.getItem('a')?.start, write.mock.calls.length]).toEqual([10, 2]);
  });
});

describe('a Preview whose Items change underneath it', () => {
  it('ends when one of its Items changes', () => {
    const { timeline } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    timeline.transact(tx => tx.updateItem('a', { duration: 50 }));

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('ends when one of its Items is removed', () => {
    const { timeline } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    timeline.transact(tx => tx.removeItem('a'));

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('stays when another Item changes', () => {
    const { timeline } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    timeline.transact(tx => tx.updateItem('b', { duration: 50 }));

    expect(timeline.state.preview.get()?.items.get('a')?.start).toBe(50);
  });

  it('stays when the owner of controlled Items passes new objects with the same values', () => {
    const items: AnyItem[] = [{ id: 'a', start: 0, duration: 100 }];
    const timeline = createTimeline({ items, onItemsChange: () => undefined });
    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    timeline.setOptions({ items: items.map(item => ({ ...item })) });

    expect(timeline.state.preview.get()?.items.get('a')?.start).toBe(50);
  });

  it('stays when the Selection changes', () => {
    const { timeline } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    timeline.setSelection({ kind: 'item', ids: ['b'] });

    expect(timeline.state.preview.get()?.items.get('a')?.start).toBe(50);
  });
});
