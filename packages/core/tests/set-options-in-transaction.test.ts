import { createTimeline } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const inTransaction = expect.objectContaining({ code: 'in-transaction' });
const a = { id: 'a', start: 0, duration: 100 };

describe('setOptions during a Transaction', () => {
  it('throws for Items inside the function of transact, whose commit would overwrite them', () => {
    const timeline = createTimeline({ defaultItems: [a] });

    expect(() =>
      timeline.transact(tx => {
        tx.updateItem('a', { start: 10 });
        timeline.setOptions({ items: [] });
      }),
    ).toThrow(inTransaction);
    expect(timeline.getItem('a')?.start).toBe(0);
  });

  it('throws for Tracks inside a beforeCommit hook', () => {
    const timeline = createTimeline({ defaultItems: [a] });
    timeline.use({ name: 'sets', beforeCommit: () => timeline.setOptions({ tracks: [] }) });

    expect(() => timeline.transact(tx => tx.updateItem('a', { start: 10 }))).toThrow(inTransaction);
  });

  it('takes other options inside a Transaction, such as the config', () => {
    const timeline = createTimeline({ defaultItems: [a] });

    timeline.transact(tx => {
      tx.updateItem('a', { start: 10 });
      timeline.setOptions({ itemOptions: {} });
    });

    expect(timeline.getItem('a')?.start).toBe(10);
  });

  it('works in onItemsChange, after the commit, as the owner of controlled Items passes them back', () => {
    const timeline = createTimeline({
      items: [a],
      onItemsChange: items => timeline.setOptions({ items }),
    });

    timeline.transact(tx => tx.updateItem('a', { start: 10 }));

    expect(timeline.getItem('a')?.start).toBe(10);
  });
});
