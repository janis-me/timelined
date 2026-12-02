import { type AnyItem, type CreateIdContext, createTimeline, type TransactionWriter } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const a: AnyItem = { id: 'a', start: 0, duration: 100 };

const copyId = (context: CreateIdContext): string =>
  context.kind === 'item' ? `${context.source.id}-copy` : 'transaction';

/** Adds a copy of `a` at `start`, with a new id. */
const addCopy =
  (start: number) =>
  (tx: TransactionWriter): void => {
    tx.addItem({ ...a, id: tx.newItemId(a), start });
  };

describe('tx.newItemId', () => {
  it('gives the id of createId for a new Item made from another', () => {
    const timeline = createTimeline({ defaultItems: [a], createId: copyId });

    timeline.transact(addCopy(500));

    expect(timeline.getItem('a-copy')?.start).toBe(500);
  });

  it('gives a random UUID without createId', () => {
    const timeline = createTimeline({ defaultItems: [a] });
    let id = '';

    timeline.transact(tx => {
      id = tx.newItemId(a);
    });

    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('gives the same id in a Preview while its change changes, so the new Item keeps its element', () => {
    const timeline = createTimeline({ defaultItems: [a], createId: copyId });
    timeline.setPreview({ ids: ['a'], write: addCopy(500) });
    const first = [...(timeline.state.preview.get()?.items.keys() ?? [])];

    timeline.setPreview({ ids: ['a'], write: addCopy(600) });

    expect([first, [...(timeline.state.preview.get()?.items.keys() ?? [])]]).toEqual([
      ['a', 'preview:a:1'],
      ['a', 'preview:a:1'],
    ]);
  });

  it('gives the id of createId when the Preview commits', () => {
    const timeline = createTimeline({ defaultItems: [a], createId: copyId });
    timeline.setPreview({ ids: ['a'], write: addCopy(500) });

    timeline.commitPreview();

    expect(timeline.getItem('a-copy')?.start).toBe(500);
  });
});
