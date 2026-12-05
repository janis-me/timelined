import { describe, expect, it } from 'vitest';
import type { Item, Track } from '../records';
import { createDraft } from '../transaction';

/** A map that counts how often all of it is read, as a copy of it would. */
class CountingMap<TRecord> extends Map<string, TRecord> {
  public reads = 0;

  public override entries(): MapIterator<[string, TRecord]> {
    this.reads += 1;
    return super.entries();
  }

  public override values(): MapIterator<TRecord> {
    this.reads += 1;
    return super.values();
  }

  public override [Symbol.iterator](): MapIterator<[string, TRecord]> {
    this.reads += 1;
    return super[Symbol.iterator]();
  }
}

function manyItems(): CountingMap<Item> {
  const items = new CountingMap<Item>();
  for (let index = 0; index < 1000; index++) {
    items.set(`i${index}`, { id: `i${index}`, start: index * 10, duration: 5 });
  }
  items.reads = 0;
  return items;
}

const context = { queryBase: () => [], newItemId: (): never => expect.unreachable() };

describe('a draft', () => {
  it('changes one Item and gives its diff without reading the others', () => {
    const items = manyItems();
    const draft = createDraft(items, new Map<string, Track>(), context);

    draft.writer.updateItem('i5', { start: 1 });
    draft.writer.removeItem('i6');
    const diff = draft.writer.diff();

    expect([items.reads, Object.keys(diff.items.updated), Object.keys(diff.items.removed)]).toEqual([
      0,
      ['i5'],
      ['i6'],
    ]);
  });

  it('keeps the place of a record that is removed and put back', () => {
    const items = manyItems();
    const draft = createDraft(items, new Map<string, Track>(), context);

    draft.writer.removeItem('i0');
    draft.writer.putItem({ id: 'i0', start: 3, duration: 5 });

    expect([...(draft.finish()?.items.keys() ?? [])].slice(0, 2)).toEqual(['i0', 'i1']);
  });

  it('has no change in a round before a round started', () => {
    const draft = createDraft(manyItems(), new Map<string, Track>(), context);

    draft.writer.updateItem('i5', { start: 1 });

    expect(draft.roundChanged()).toBe(false);
  });
});
