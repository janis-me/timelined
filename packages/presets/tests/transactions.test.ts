import { type AnyItem, createTimeline, createView, TimelinedError, type Transaction } from '@timelined/core';
import { type EditorPreset, editorPreset } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';

const a = { id: 'a', start: 0, duration: 1000 };
const b = { id: 'b', start: 2000, duration: 1000 };
const none = { added: {}, updated: {}, removed: {} };

function timelineWithTwoItems() {
  const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), defaultItems: [a, b] });
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  return { timeline, transactions };
}

describe('tx.queryRange', () => {
  it('finds the Items of a Track as the Transaction has them so far', () => {
    const { timeline } = timelineWithTwoItems();
    const found: string[][] = [];

    timeline.transact(tx => {
      tx.updateItem('b', { start: 500 });
      tx.addItem({ id: 'c', start: 900, duration: 10 });
      tx.removeItem('a');
      found.push(tx.queryRange(undefined, 0, 1000).map(item => item.id));
    });

    expect(found).toEqual([['b', 'c']]);
  });

  it('finds an Item that touches the range, as queryRange of the Timeline does', () => {
    const { timeline } = timelineWithTwoItems();
    const found: string[][] = [];

    timeline.transact(tx => {
      tx.updateItem('b', { start: 2500 });
      found.push(tx.queryRange(undefined, 1000, 1000).map(item => item.id));
    });

    expect(found).toEqual([['a']]);
  });

  it('finds an Item that the Transaction moved onto the Track', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      defaultTracks: [{ id: 't1' }, { id: 't2' }],
      defaultItems: [{ id: 'x', trackId: 't2', start: 0, duration: 10 }],
    });
    const found: string[][] = [];

    timeline.transact(tx => {
      tx.updateItem('x', { trackId: 't1' });
      found.push(tx.queryRange('t1', 0, 10).map(item => item.id));
    });

    expect(found).toEqual([['x']]);
  });

  it('finds the Items that a controlled owner has not passed back yet', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      items: [a, b],
      onItemsChange: () => undefined,
    });
    timeline.transact(tx => tx.updateItem('b', { start: 500 }));
    const found: string[][] = [];

    timeline.transact(tx => {
      found.push(tx.queryRange(undefined, 400, 600).map(item => item.id));
    });

    expect(found).toEqual([['a', 'b']]);
  });

  it('leaves out an Item that the Transaction moved away from the range', () => {
    const { timeline } = timelineWithTwoItems();
    const found: string[][] = [];

    timeline.transact(tx => {
      tx.updateItem('a', { start: 5000 });
      found.push(tx.queryRange(undefined, 0, 1000).map(item => item.id));
    });

    expect(found).toEqual([[]]);
  });
});

describe('tx.splitItem', () => {
  it('cuts an Item as the split Command does', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      defaultItems: [a],
      createId: () => 'a-right',
    });

    timeline.transact(tx => tx.splitItem('a', 400));

    expect([timeline.getItem('a')?.duration, timeline.getItem('a-right')?.start]).toEqual([400, 400]);
  });

  it('returns the id of the right part', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      defaultItems: [a],
      createId: () => 'a-right',
    });
    let right: string | null = null;

    timeline.transact(tx => {
      right = tx.splitItem('a', 400);
    });

    expect(right).toBe('a-right');
  });

  it('leaves the Item as it was when the id of the right part is taken', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      defaultItems: [a],
      createId: () => 'a',
    });

    timeline.transact(tx => {
      expect(() => tx.splitItem('a', 400)).toThrow();
    });

    expect(timeline.getItem('a')).toEqual(a);
  });

  it('cuts nothing and returns null for a time that is not inside the Item', () => {
    const { timeline, transactions } = timelineWithTwoItems();
    let right: string | null = 'unset';

    timeline.transact(tx => {
      right = tx.splitItem('a', 1000);
    });

    expect([right, transactions.length]).toEqual([null, 0]);
  });
});

describe('putItem', () => {
  it('replaces the whole Item, so a field that the new one leaves out is gone', () => {
    const { timeline } = timelineWithTwoItems();
    timeline.transact(tx => tx.updateItem('a', { label: 'A' }));

    timeline.transact(tx => tx.putItem({ id: 'a', start: 10, duration: 1000 }));

    expect(timeline.getItem('a')).toEqual({ id: 'a', start: 10, duration: 1000 });
  });

  it('replaces an Item whose fields are as many and as undefined, but under other names', () => {
    const { timeline } = timelineWithTwoItems();
    // From plain JavaScript, where a field can be there with the value undefined.
    const c: AnyItem = { id: 'c', start: 0 };
    const withLabel: AnyItem = Object.assign({}, c, { label: undefined });
    const withType: AnyItem = Object.assign({}, c, { type: undefined });
    timeline.transact(tx => tx.putItem(withLabel));

    timeline.transact(tx => tx.putItem(withType));

    expect(Object.keys(timeline.getItem('c') ?? {})).toEqual(['id', 'start', 'type']);
  });

  it('keeps the place of the Item in the order', () => {
    const { timeline } = timelineWithTwoItems();

    timeline.transact(tx => tx.putItem({ id: 'a', start: 10, duration: 1000 }));

    expect([...timeline.state.items.get().keys()]).toEqual(['a', 'b']);
  });

  it('adds an Item that is not there', () => {
    const { timeline } = timelineWithTwoItems();

    timeline.transact(tx => tx.putItem({ id: 'c', start: 5000 }));

    expect(timeline.getItem('c')?.start).toBe(5000);
  });

  it('throws for an invalid Item', () => {
    const { timeline } = timelineWithTwoItems();

    expect(() => timeline.transact(tx => tx.putItem({ id: 'a', start: Number.NaN }))).toThrow(TimelinedError);
  });
});

describe('putTrack', () => {
  it('replaces the whole Track', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      defaultTracks: [{ id: 't1', collapsed: true }],
    });

    timeline.transact(tx => tx.putTrack({ id: 't1' }));

    expect(timeline.state.tracks.get().get('t1')).toEqual({ id: 't1' });
  });
});

describe('a Transaction', () => {
  it('adds an Item', () => {
    const { timeline } = timelineWithTwoItems();
    const c = { id: 'c', start: 5000 };

    const transaction = timeline.transact(tx => tx.addItem(c));

    expect(timeline.getItem('c')).toBe(c);
    expect({ items: transaction?.items, tracks: transaction?.tracks }).toEqual({
      items: { added: { c }, updated: {}, removed: {} },
      tracks: none,
    });
  });

  it('updates an Item with a new record and leaves the other records as they are', () => {
    const { timeline } = timelineWithTwoItems();

    const transaction = timeline.transact(tx => tx.updateItem('a', { start: 500 }));

    expect(timeline.getItem('a')).toEqual({ id: 'a', start: 500, duration: 1000 });
    expect(timeline.getItem('b')).toBe(b);
    expect({ items: transaction?.items, tracks: transaction?.tracks }).toEqual({
      items: { added: {}, updated: { a: [a, { id: 'a', start: 500, duration: 1000 }] }, removed: {} },
      tracks: none,
    });
  });

  it('removes an Item', () => {
    const { timeline } = timelineWithTwoItems();

    const transaction = timeline.transact(tx => tx.removeItem('a'));

    expect(timeline.getItem('a')).toBeUndefined();
    expect({ items: transaction?.items, tracks: transaction?.tracks }).toEqual({
      items: { added: {}, updated: {}, removed: { a } },
      tracks: none,
    });
  });

  it('squashes several changes of one Item into one', () => {
    const { timeline } = timelineWithTwoItems();

    const transaction = timeline.transact(tx => {
      tx.updateItem('a', { start: 500 });
      tx.updateItem('a', { duration: 300 });
    });

    expect(transaction?.items.updated).toEqual({ a: [a, { id: 'a', start: 500, duration: 300 }] });
  });

  it('adds an Item with the values of a later update in the same Transaction', () => {
    const { timeline } = timelineWithTwoItems();

    const transaction = timeline.transact(tx => {
      tx.addItem({ id: 'c', start: 5000 });
      tx.updateItem('c', { start: 6000 });
    });

    expect(transaction?.items).toEqual({ added: { c: { id: 'c', start: 6000 } }, updated: {}, removed: {} });
  });

  it('removes an Item as it was before an update in the same Transaction', () => {
    const { timeline } = timelineWithTwoItems();

    const transaction = timeline.transact(tx => {
      tx.updateItem('a', { start: 500 });
      tx.removeItem('a');
    });

    expect(transaction?.items).toEqual({ added: {}, updated: {}, removed: { a } });
  });

  it('updates an Item that is removed and added again with other values', () => {
    const { timeline } = timelineWithTwoItems();
    const replacement = { id: 'a', start: 700 };

    const transaction = timeline.transact(tx => {
      tx.removeItem('a');
      tx.addItem(replacement);
    });

    expect(transaction?.items).toEqual({ added: {}, updated: { a: [a, replacement] }, removed: {} });
  });

  it('records an Item whose id is the name of an object property', () => {
    const { timeline } = timelineWithTwoItems();

    const transaction = timeline.transact(tx => tx.addItem({ id: '__proto__', start: 0 }));

    expect(Object.keys(transaction?.items.added ?? {})).toEqual(['__proto__']);
  });

  it('keeps the Tracks and the visible Tracks as they are when only Items change', () => {
    const { timeline } = timelineWithTwoItems();
    const tracks = timeline.state.tracks.get();
    const visibleTracks = timeline.state.visibleTracks.get();

    timeline.transact(tx => tx.removeItem('a'));

    expect(timeline.state.tracks.get()).toBe(tracks);
    expect(timeline.state.visibleTracks.get()).toBe(visibleTracks);
  });

  it('notifies a subscriber of the Items once, however many Items changed', () => {
    const { timeline } = timelineWithTwoItems();
    const listener = vi.fn();
    timeline.state.items.subscribe(listener);

    timeline.transact(tx => {
      tx.updateItem('a', { start: 500 });
      tx.removeItem('b');
    });

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('emits the transaction event with what it returns', () => {
    const { timeline, transactions } = timelineWithTwoItems();

    const transaction = timeline.transact(tx => tx.removeItem('a'));

    expect(transactions).toEqual([transaction]);
  });

  it('is not emitted to a listener that unsubscribed', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), defaultItems: [a] });
    const listener = vi.fn();
    const unsubscribe = timeline.on('transaction', listener);

    unsubscribe();
    timeline.transact(tx => tx.removeItem('a'));

    expect(listener).not.toHaveBeenCalled();
  });
});

describe('a Transaction that changes nothing', () => {
  it('returns null and emits nothing when an Item is added and removed again', () => {
    const { timeline, transactions } = timelineWithTwoItems();
    const before = timeline.state.items.get();

    const transaction = timeline.transact(tx => {
      tx.addItem({ id: 'c', start: 5000 });
      tx.removeItem('c');
    });

    expect(transaction).toBeNull();
    expect(transactions).toEqual([]);
    expect(timeline.state.items.get()).toBe(before);
  });

  it('returns null and keeps the record when an Item is updated to the values it has', () => {
    const { timeline } = timelineWithTwoItems();

    const transaction = timeline.transact(tx => tx.updateItem('a', { start: 0 }));

    expect(transaction).toBeNull();
    expect(timeline.getItem('a')).toBe(a);
  });

  it('returns null when an Item ends up as it started', () => {
    const { timeline } = timelineWithTwoItems();

    const transaction = timeline.transact(tx => {
      tx.updateItem('a', { start: 500 });
      tx.updateItem('a', { start: 0 });
    });

    expect(transaction).toBeNull();
    expect(timeline.getItem('a')).toBe(a);
  });

  it('returns null when an Item that does not exist is removed', () => {
    const { timeline } = timelineWithTwoItems();

    expect(timeline.transact(tx => tx.removeItem('missing'))).toBeNull();
  });
});

describe('a transact call inside another one', () => {
  it('joins the outer Transaction and returns null itself', () => {
    const { timeline, transactions } = timelineWithTwoItems();
    let inner: Transaction | null | undefined;

    const outer = timeline.transact(tx => {
      tx.removeItem('a');
      inner = timeline.transact(nested => nested.removeItem('b'));
    });

    expect(inner).toBeNull();
    expect(outer?.items.removed).toEqual({ a, b });
    expect(transactions).toEqual([outer]);
  });
});

describe('an error inside a Transaction', () => {
  it('is thrown to the caller, and nothing changes and nothing is emitted', () => {
    const { timeline, transactions } = timelineWithTwoItems();

    expect(() =>
      timeline.transact(tx => {
        tx.removeItem('a');
        throw new Error('boom');
      }),
    ).toThrow('boom');

    expect(timeline.getItem('a')).toBe(a);
    expect(transactions).toEqual([]);
  });

  it('does not make the next Transaction join the failed one', () => {
    const { timeline } = timelineWithTwoItems();
    expect(() =>
      timeline.transact(() => {
        throw new Error('boom');
      }),
    ).toThrow('boom');

    const transaction = timeline.transact(tx => tx.removeItem('b'));

    expect(transaction?.items.removed).toEqual({ b });
  });

  it('has the code duplicate-id when an Item is added with an id that exists', () => {
    const { timeline } = timelineWithTwoItems();

    const add = () => timeline.transact(tx => tx.addItem({ id: 'a', start: 9000 }));

    expect(add).toThrow(TimelinedError);
    expect(add).toThrow(expect.objectContaining({ code: 'duplicate-id' }));
  });

  it('has the code unknown-item when an Item that does not exist is updated', () => {
    const { timeline } = timelineWithTwoItems();

    const update = () => timeline.transact(tx => tx.updateItem('missing', { start: 1 }));

    expect(update).toThrow(expect.objectContaining({ code: 'unknown-item' }));
  });
});

describe('an error in a listener of the transaction event', () => {
  it('goes to onError, and the other listeners still run', () => {
    const onError = vi.fn();
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), defaultItems: [a], onError });
    const error = new Error('listener failed');
    const second = vi.fn();
    timeline.on('transaction', () => {
      throw error;
    });
    timeline.on('transaction', second);

    const transaction = timeline.transact(tx => tx.removeItem('a'));

    expect(onError).toHaveBeenCalledExactlyOnceWith(error);
    expect(second).toHaveBeenCalledExactlyOnceWith(transaction);
  });
});

describe('a listener of the transaction event', () => {
  it('that runs a Transaction itself lets every listener get the first one before the second', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), defaultItems: [a, b] });
    const seen: Transaction[] = [];
    timeline.on('transaction', () => {
      timeline.transact(tx => tx.removeItem('b'));
    });
    timeline.on('transaction', transaction => seen.push(transaction));

    timeline.transact(tx => tx.removeItem('a'));

    expect(seen.map(transaction => Object.keys(transaction.items.removed))).toEqual([['a'], ['b']]);
  });

  it('that is added while an event is emitted does not get that event', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), defaultItems: [a] });
    const late = vi.fn();
    timeline.on('transaction', () => {
      timeline.on('transaction', late);
    });

    timeline.transact(tx => tx.removeItem('a'));

    expect(late).not.toHaveBeenCalled();
  });
});

describe('after a Transaction', () => {
  it('an Item that stays keeps its place in the Selection, whatever its id', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      defaultItems: [a, { id: 'constructor', start: 0 }],
    });
    timeline.commands.select({ ids: ['constructor'] });

    timeline.transact(tx => tx.removeItem('a'));

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['constructor'] });
  });

  it('a subscriber of the Items already sees the Selection without the removed Items', () => {
    const { timeline } = timelineWithTwoItems();
    timeline.commands.select({ ids: ['a', 'b'] });
    const selected: (readonly string[])[] = [];
    timeline.state.items.subscribe(() => selected.push(timeline.state.selection.get().ids));

    timeline.transact(tx => tx.removeItem('a'));

    expect(selected).toEqual([['b']]);
  });

  it('a removed Item is no longer in the Selection', () => {
    const { timeline } = timelineWithTwoItems();
    timeline.commands.select({ ids: ['a', 'b'] });

    timeline.transact(tx => tx.removeItem('a'));

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['b'] });
  });

  it('the visible Items of a Track follow the change', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), defaultItems: [a, b] });
    const view = createView(timeline);
    view.setWidth(1000);
    const visible = view.visibleItems(undefined);
    expect(visible.get()).toEqual(['a', 'b']);

    timeline.transact(tx => tx.updateItem('a', { start: 3000 }));

    expect(visible.get()).toEqual(['b', 'a']);
  });

  it('the visible Items of a Track keep their list when the same Items are in the same order', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), defaultItems: [a, b] });
    const view = createView(timeline);
    view.setWidth(1000);
    const visible = view.visibleItems(undefined);
    const before = visible.get();

    timeline.transact(tx => tx.updateItem('a', { duration: 500 }));

    expect(visible.get()).toBe(before);
  });
});
