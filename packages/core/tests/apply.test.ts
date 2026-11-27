import { type AnyItem, createTimeline, invertDiff, type Transaction } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const a: AnyItem = { id: 'a', trackId: 't1', start: 0, duration: 100, label: 'A' };
const b: AnyItem = { id: 'b', trackId: 't1', start: 200, duration: 100 };

/** The Transaction that a change made, for a test that knows it changes something. */
function committed(transaction: Transaction | null): Transaction {
  if (!transaction) {
    throw new Error('The change changed nothing.');
  }
  return transaction;
}

/** `a` from 0 to 100 with the label "A", and `b` from 200 to 300, on the Track `t1`. */
function setup() {
  const timeline = createTimeline<AnyItem>({ defaultTracks: [{ id: 't1' }], defaultItems: [a, b] });
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  const ids = () => [...timeline.state.items.get().keys()];
  return { timeline, transactions, ids };
}

describe('timeline.apply', () => {
  it('makes the changes of a diff', () => {
    const { timeline, ids } = setup();

    timeline.apply({
      items: {
        added: { c: { id: 'c', trackId: 't1', start: 500, duration: 10 } },
        updated: { a: [a, { ...a, start: 50 }] },
        removed: { b },
      },
    });

    expect([ids(), timeline.getItem('a')?.start]).toEqual([['a', 'c'], 50]);
  });

  it('makes them in one Transaction', () => {
    const { timeline, transactions } = setup();

    timeline.apply({ items: { added: { c: { id: 'c', start: 500 } }, updated: {}, removed: { b } } });

    expect(transactions).toHaveLength(1);
  });

  it('removes a field that is there but undefined before the update, and gone after it', () => {
    const { timeline } = setup();
    // From plain JavaScript, where a field can be there with the value undefined.
    const withUndefined: AnyItem = Object.assign({}, a, { label: undefined });
    timeline.transact(tx => tx.putItem(withUndefined));
    const { label: _gone, ...without } = withUndefined;

    timeline.apply({ items: { added: {}, updated: { a: [withUndefined, without] }, removed: {} } });

    expect(Object.hasOwn(timeline.getItem('a') ?? {}, 'label')).toBe(false);
  });

  it('brings back a removed Track with its Items and the Tracks below it, when its removal is undone', () => {
    const { timeline } = setup();
    timeline.transact(tx => tx.addTrack({ id: 'child', parentId: 't1' }));
    const removed = committed(timeline.transact(tx => tx.removeTrack('t1')));

    timeline.apply({ items: invertDiff(removed.items), tracks: invertDiff(removed.tracks) }, { source: 'history' });

    const sorted = (keys: Iterable<string>) => [...keys].sort((x, y) => x.localeCompare(y));
    expect([sorted(timeline.state.tracks.get().keys()), sorted(timeline.state.items.get().keys())]).toEqual([
      ['child', 't1'],
      ['a', 'b'],
    ]);
  });

  it('updates a Track', () => {
    const { timeline } = setup();

    timeline.apply({
      tracks: { added: {}, updated: { t1: [{ id: 't1' }, { id: 't1', collapsed: true }] }, removed: {} },
    });

    expect(timeline.state.tracks.get().get('t1')?.collapsed).toBe(true);
  });

  it('runs the beforeCommit hooks for a diff from code', () => {
    const { timeline } = setup();
    let runs = 0;
    timeline.use({
      name: 'count',
      beforeCommit() {
        runs += 1;
      },
    });

    timeline.apply({ items: { added: {}, updated: { a: [a, { ...a, start: 5 }] }, removed: {} } });

    expect(runs).toBe(1);
  });

  it('replaces an updated record, so a field that the new one leaves out is gone', () => {
    const { timeline } = setup();

    timeline.apply({
      items: { added: {}, updated: { a: [a, { id: 'a', trackId: 't1', start: 0, duration: 100 }] }, removed: {} },
    });

    expect(timeline.getItem('a')?.label).toBeUndefined();
  });

  it('keeps a field that changed in between, for an update of another field', () => {
    const { timeline } = setup();
    const moved = committed(timeline.transact(tx => tx.updateItem('a', { start: 40 })));
    timeline.transact(tx => tx.updateItem('a', { label: 'Renamed' }));

    timeline.apply({ items: invertDiff(moved.items) });

    expect([timeline.getItem('a')?.start, timeline.getItem('a')?.label]).toEqual([0, 'Renamed']);
  });

  it('skips an update of a record that is gone', () => {
    const { timeline, ids } = setup();
    const moved = committed(timeline.transact(tx => tx.updateItem('a', { start: 40 })));
    timeline.transact(tx => tx.removeItem('a'));

    timeline.apply({ items: invertDiff(moved.items) });

    expect(ids()).toEqual(['b']);
  });

  it('undoes a Transaction with its inverted diff', () => {
    const { timeline } = setup();
    const done = committed(
      timeline.transact(tx => {
        tx.updateItem('a', { start: 40 });
        tx.removeItem('b');
        tx.addItem({ id: 'c', trackId: 't1', start: 500, duration: 10 });
      }),
    );

    timeline.apply({ items: invertDiff(done.items), tracks: invertDiff(done.tracks) }, { source: 'history' });

    expect([timeline.getItem('a')?.start, timeline.getItem('b')?.start, timeline.getItem('c')]).toEqual([
      0,
      200,
      undefined,
    ]);
  });

  it('puts the record of the diff in place of the one there, for an added record whose id is taken', () => {
    const { timeline } = setup();

    timeline.apply({ items: { added: { a: { id: 'a', trackId: 't1', start: 70 } }, updated: {}, removed: {} } });

    expect(timeline.getItem('a')?.start).toBe(70);
  });

  it('skips a removed record that is gone already', () => {
    const { timeline, ids } = setup();
    timeline.transact(tx => tx.removeItem('b'));

    timeline.apply({ items: { added: {}, updated: {}, removed: { b: { id: 'b', trackId: 't1', start: 200 } } } });

    expect(ids()).toEqual(['a']);
  });

  it('labels the Transaction with the meta it gets', () => {
    const { timeline, transactions } = setup();

    timeline.apply(
      { items: { added: {}, updated: { a: [a, { ...a, start: 5 }] }, removed: {} } },
      { source: 'remote' },
    );

    expect(transactions[0]?.source).toBe('remote');
  });

  it('changes Tracks too', () => {
    const { timeline } = setup();

    timeline.apply({ tracks: { added: { t2: { id: 't2' } }, updated: {}, removed: {} } });

    expect(timeline.state.visibleTracks.get().map(track => track.trackId)).toEqual(['t1', 't2']);
  });
});
