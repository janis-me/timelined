import { createTimeline, type Item, type Transaction, type TransactionWriter } from '@timelined/core';
import { constrain, itemsTaking } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';

/** `a` from 0 to 100 and `b` from 200 to 300, on the implicit Track. */
function setup() {
  const timeline = createTimeline<Item>({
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

  it('keeps the Key mode it claims in the Preview', () => {
    const { timeline } = setup();
    const mode = { active: () => false, exclusive: true };

    timeline.setPreview({ ids: ['a'], write: moveA(50), keyMode: mode });

    expect(timeline.state.preview.get()?.keyMode).toBe(mode);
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
      const a = tx.getItem('a') as Item;
      tx.updateItem('a', { start: a.start + 10 });
    });
    const { timeline } = setup();
    timeline.setPreview({ ids: ['a'], write });

    timeline.commitPreview();

    expect([timeline.getItem('a')?.start, write.mock.calls.length]).toEqual([10, 2]);
  });
});

describe('a Preview whose Items change underneath it', () => {
  it('ends when one of its Items changes its place: its start, its duration or its Track', () => {
    const { timeline } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    timeline.transact(tx => tx.updateItem('a', { duration: 50 }));

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('goes on, with the new value, when one of its Items changes another field', () => {
    const { timeline } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    timeline.transact(tx => tx.updateItem('a', { label: 'renamed' }));

    expect(timeline.state.preview.get()?.items.get('a')).toEqual({
      id: 'a',
      start: 50,
      duration: 100,
      label: 'renamed',
    });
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
    const items: Item[] = [{ id: 'a', start: 0, duration: 100 }];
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

describe('a Preview whose hook throws', () => {
  it('has the write of the latest call, with the Items of the last Preview that worked, so its Gesture goes on', () => {
    const onError = vi.fn();
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 100 }],
      plugins: [
        ...editorPreset(),
        {
          name: 'fails-late',
          beforeCommit: (_, { edit }) => {
            if ((edit.items.updated.a?.[1].start ?? 0) >= 60) {
              throw new Error('hook');
            }
          },
        },
      ],
      onError,
    });
    timeline.setPreview({ ids: ['a'], write: moveA(50) });
    const write = moveA(60);

    timeline.setPreview({ ids: ['a'], write });

    const shown = timeline.state.preview.get();
    expect([shown?.write === write, shown?.items.get('a')?.start, onError.mock.calls.length]).toEqual([true, 50, 1]);
  });
});

describe('a Preview of controlled Items', () => {
  it('stays when the owner passes new objects with the same nested values', () => {
    const items: Item[] = [{ id: 'a', start: 0, duration: 100, options: { movable: true } }];
    const timeline = createTimeline({ items, onItemsChange: () => undefined });
    timeline.setPreview({ ids: ['a'], write: moveA(50) });

    timeline.setOptions({ items: [{ id: 'a', start: 0, duration: 100, options: { movable: true } }] });

    expect(timeline.state.preview.get()?.items.get('a')?.start).toBe(50);
  });

  it('stays for an id that is not an Item yet while other Items change', () => {
    const items: Item[] = [{ id: 'a', start: 0, duration: 100 }];
    const timeline = createTimeline({ items, onItemsChange: () => undefined });
    timeline.setPreview({ ids: ['a', 'soon'], write: moveA(50) });

    timeline.setOptions({ items: [...items, { id: 'b', start: 300, duration: 10 }] });

    expect(timeline.state.preview.get()?.items.get('a')?.start).toBe(50);
  });
});

describe('the meta of commitPreview', () => {
  it('goes over the meta of the request, field by field', () => {
    const { timeline, transactions } = setup();
    timeline.setPreview({ ids: ['a'], write: moveA(50), meta: { source: 'user', command: 'move' } });

    timeline.commitPreview({ command: 'drop' });

    expect([transactions[0]?.source, transactions[0]?.command]).toEqual(['user', 'drop']);
  });
});

describe('constrain', () => {
  it('throws for a delta that is not a finite number', () => {
    const { timeline } = setup();
    timeline.setSelection({ kind: 'item', ids: ['a'] });
    const items = itemsTaking(timeline, { kind: 'move', delta: 0, trackDelta: 0 });

    expect(() => constrain(timeline, { kind: 'move', delta: Number.NaN, trackDelta: 0, items })).toThrow(
      'The delta of a change',
    );
  });
});
