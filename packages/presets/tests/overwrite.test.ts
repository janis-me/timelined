import { type AnyItem, createTimeline, type TimelineOptions } from '@timelined/core';
import { overwritePlugin } from '@timelined/presets';
import { describe, expect, it } from 'vitest';

/** `long` from 0 to 1000 on `t1`, `short` from 2000 to 2100 on `t1`, and `other` from 0 to 1000 on `t2`. */
function setup(options: Omit<TimelineOptions, 'plugins'> = {}) {
  const timeline = createTimeline<AnyItem>({
    defaultTracks: [{ id: 't1' }, { id: 't2' }],
    defaultItems: [
      { id: 'long', trackId: 't1', start: 0, duration: 1000 },
      { id: 'short', trackId: 't1', start: 2000, duration: 100 },
      { id: 'other', trackId: 't2', start: 0, duration: 1000 },
    ],
    createId: context => (context.kind === 'item' ? 'right' : 'transaction'),
    ...options,
  });
  timeline.use(overwritePlugin());
  const spans = () =>
    [...timeline.state.items.get().values()]
      .filter(item => item.trackId === 't1')
      .map(item => [item.id, item.start, item.duration])
      .sort((x, y) => Number(x[1]) - Number(y[1]));
  return { timeline, spans };
}

describe('the overwrite hook', () => {
  it('splits an Item around one that lands inside it', () => {
    const { timeline, spans } = setup();

    timeline.transact(tx => tx.updateItem('short', { start: 400 }));

    expect(spans()).toEqual([
      ['long', 0, 400],
      ['short', 400, 100],
      ['right', 500, 500],
    ]);
  });

  it('cuts nothing for an Item of no duration inside another', () => {
    const { timeline, spans } = setup();

    timeline.transact(tx => tx.updateItem('short', { start: 500, duration: 0 }));

    expect(spans()).toEqual([
      ['long', 0, 1000],
      ['short', 500, 0],
    ]);
  });

  it('trims the end of an Item that the edited one covers from its start on', () => {
    const { timeline, spans } = setup();

    timeline.transact(tx => tx.updateItem('short', { start: 950 }));

    expect(spans()).toEqual([
      ['long', 0, 950],
      ['short', 950, 100],
    ]);
  });

  it('trims the start of an Item that the edited one covers up to its end', () => {
    const { timeline, spans } = setup();

    timeline.transact(tx => tx.updateItem('short', { start: -50 }));

    expect(spans()).toEqual([
      ['short', -50, 100],
      ['long', 50, 950],
    ]);
  });

  it('removes an Item that the edited one covers whole', () => {
    const { timeline, spans } = setup();

    timeline.transact(tx => tx.updateItem('short', { start: -100, duration: 1500 }));

    expect(spans()).toEqual([['short', -100, 1500]]);
  });

  it('leaves the Items on other Tracks as they are', () => {
    const { timeline } = setup();

    timeline.transact(tx => tx.updateItem('short', { start: 400 }));

    expect(timeline.getItem('other')).toEqual({ id: 'other', trackId: 't2', start: 0, duration: 1000 });
  });

  it('cuts for an Item that is added', () => {
    const { timeline, spans } = setup();

    timeline.transact(tx => tx.addItem({ id: 'new', trackId: 't1', start: 900, duration: 200 }));

    expect(spans()[0]).toEqual(['long', 0, 900]);
  });

  it('lets the edited Items of one change keep their own overlaps', () => {
    const { timeline } = setup();

    timeline.transact(tx => {
      tx.updateItem('long', { start: 3000 });
      tx.updateItem('short', { start: 3500 });
    });

    expect(timeline.getItem('long')?.duration).toBe(1000);
  });

  it('does not let a part it cut go on to cut an overlap that was there before', () => {
    const timeline = createTimeline<AnyItem>({
      defaultItems: [
        { id: 'a', start: 0, duration: 1000 },
        { id: 'b', start: 800, duration: 400 },
        { id: 'c', start: 5000, duration: 100 },
      ],
    });
    timeline.use(overwritePlugin());

    timeline.transact(tx => tx.updateItem('c', { start: 100 }));

    expect(timeline.getItem('b')).toEqual({ id: 'b', start: 800, duration: 400 });
  });

  it('gives the right part of a split the patch of onSplit of its type', () => {
    const { timeline } = setup({
      itemTypes: { default: { onSplit: (item, at) => [{}, { label: `${item.id} from ${at}` }] } },
    });

    timeline.transact(tx => tx.updateItem('short', { start: 400 }));

    expect(timeline.getItem('right')?.label).toBe('long from 500');
  });

  it('does not split an Item that is not splittable', () => {
    const { timeline, spans } = setup({ itemOptions: { splittable: false } });

    timeline.transact(tx => tx.updateItem('short', { start: 400 }));

    expect(spans()[0]).toEqual(['long', 0, 1000]);
  });

  it('does not trim the end of an Item whose end may not move', () => {
    const { timeline, spans } = setup({ itemOptions: { resizable: 'start' } });

    timeline.transact(tx => tx.updateItem('short', { start: 950 }));

    expect(spans()[0]).toEqual(['long', 0, 1000]);
  });

  it('does not trim the start of an Item whose start may not move', () => {
    const { timeline, spans } = setup({ itemOptions: { resizable: 'end' } });

    timeline.transact(tx => tx.updateItem('short', { start: -50 }));

    expect(spans()[1]).toEqual(['long', 0, 1000]);
  });

  it('does not remove an Item that is not removable', () => {
    const { timeline, spans } = setup({ itemOptions: { removable: false } });

    timeline.transact(tx => tx.updateItem('short', { start: -100, duration: 1500 }));

    expect(spans().map(([id]) => id)).toEqual(['short', 'long']);
  });

  it('does not cut for an undo, whose diff is complete already', () => {
    const { timeline, spans } = setup();

    timeline.transact(tx => tx.updateItem('short', { start: 400 }), { source: 'history' });

    expect(spans()[0]).toEqual(['long', 0, 1000]);
  });

  it('does not cut for a Point', () => {
    const { timeline, spans } = setup();

    timeline.transact(tx => tx.addItem({ id: 'marker', trackId: 't1', start: 500 }));

    expect(spans()[0]).toEqual(['long', 0, 1000]);
  });

  it('does not throw for a part that the same Transaction added, which it leaves as it is', () => {
    const { timeline } = setup();

    // The new Item splits `long`, and `short` lands on the right part, which this Transaction added.
    timeline.transact(tx => {
      tx.addItem({ id: 'new', trackId: 't1', start: 500, duration: 100 });
      tx.updateItem('short', { start: 700 });
    });

    expect(timeline.getItem('right')).toEqual({ id: 'right', trackId: 't1', start: 600, duration: 400 });
  });

  it('cuts in the same Transaction as the edit', () => {
    const { timeline } = setup();
    let count = 0;
    timeline.on('transaction', () => {
      count += 1;
    });

    timeline.transact(tx => tx.updateItem('short', { start: 400 }));

    expect(count).toBe(1);
  });
});
