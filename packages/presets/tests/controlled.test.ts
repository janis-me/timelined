import { type AnyItem, type AnyTrack, createTimeline, orderBetween, type Transaction } from '@timelined/core';
import { type EditorPreset, editorPreset } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';

const a = { id: 'a', start: 0, duration: 1000 };
const b = { id: 'b', start: 2000, duration: 1000 };
const moved = { id: 'a', start: 500, duration: 1000 };

// With order keys, so the Timeline does not give them new ones and they stay the same objects.
const video = { id: 'video', order: orderBetween() };
const audio = { id: 'audio', order: orderBetween(video.order) };

describe('controlled Items', () => {
  it('stay as they are after a Transaction', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a, b] });

    timeline.transact(tx => tx.updateItem('a', { start: 500 }));

    expect(timeline.getItem('a')).toBe(a);
  });

  it('are reported to onItemsChange as they would be after the Transaction', () => {
    const onItemsChange = vi.fn<(items: AnyItem[], transaction: Transaction) => void>();
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a, b], onItemsChange });

    const transaction = timeline.transact(tx => tx.updateItem('a', { start: 500 }));

    expect(onItemsChange).toHaveBeenCalledExactlyOnceWith([moved, b], transaction);
  });

  it('are reported with an earlier Transaction that the owner did not answer yet', () => {
    const onItemsChange = vi.fn<(items: AnyItem[], transaction: Transaction) => void>();
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a], onItemsChange });
    const c = { id: 'c', start: 5000 };
    const d = { id: 'd', start: 6000 };

    timeline.transact(tx => tx.addItem(c));
    timeline.transact(tx => tx.addItem(d));

    expect(onItemsChange.mock.calls.map(([items]) => items)).toEqual([
      [a, c],
      [a, c, d],
    ]);
  });

  it('are reported without an earlier Transaction that the owner answered with the same Items', () => {
    const onItemsChange = vi.fn<(items: AnyItem[], transaction: Transaction) => void>();
    const items = [a];
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items, onItemsChange });
    const c = { id: 'c', start: 5000 };
    const d = { id: 'd', start: 6000 };

    timeline.transact(tx => tx.addItem(c));
    timeline.setOptions({ items });
    timeline.transact(tx => tx.addItem(d));

    expect(onItemsChange.mock.lastCall?.[0]).toEqual([a, d]);
  });

  it('are reported without an earlier Transaction that the owner left unanswered, once the code that made it is done', async () => {
    const onItemsChange = vi.fn<(items: AnyItem[], transaction: Transaction) => void>();
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a], onItemsChange });
    const c = { id: 'c', start: 5000 };
    const d = { id: 'd', start: 6000 };

    timeline.transact(tx => tx.addItem(c));
    await Promise.resolve();
    timeline.transact(tx => tx.addItem(d));

    expect(onItemsChange.mock.lastCall?.[0]).toEqual([a, d]);
  });

  it('keep an earlier Transaction that the owner did not answer when another option is set', () => {
    const onItemsChange = vi.fn<(items: AnyItem[], transaction: Transaction) => void>();
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a], onItemsChange });
    const c = { id: 'c', start: 5000 };
    const d = { id: 'd', start: 6000 };

    timeline.transact(tx => tx.addItem(c));
    timeline.setOptions({ onError: () => undefined });
    timeline.transact(tx => tx.addItem(d));

    expect(onItemsChange.mock.lastCall?.[0]).toEqual([a, c, d]);
  });

  it('become uncontrolled when the option is set to undefined, and keep their value', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a, b] });

    timeline.setOptions({ items: undefined });
    timeline.transact(tx => tx.removeItem('a'));

    expect([...timeline.state.items.get().keys()]).toEqual(['b']);
  });

  it('change when the owner passes the next Items back', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a, b] });

    timeline.setOptions({ items: [moved, b] });

    expect([...timeline.state.items.get().values()]).toEqual([moved, b]);
  });

  it('emit the transaction event for a Transaction', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a, b] });
    const listener = vi.fn();
    timeline.on('transaction', listener);

    const transaction = timeline.transact(tx => tx.removeItem('a'));

    expect(listener).toHaveBeenCalledExactlyOnceWith(transaction);
  });

  it('emit no transaction event when the owner passes Items back', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a, b] });
    const listener = vi.fn();
    timeline.on('transaction', listener);

    timeline.setOptions({ items: [b] });

    expect(listener).not.toHaveBeenCalled();
  });

  it('do not report to onItemsChange when the owner passes Items back', () => {
    const onItemsChange = vi.fn();
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a, b], onItemsChange });

    timeline.setOptions({ items: [b] });

    expect(onItemsChange).not.toHaveBeenCalled();
  });

  it('do not notify a subscriber when the owner passes the same array again', () => {
    const items = [a, b];
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items });
    const listener = vi.fn();
    timeline.state.items.subscribe(listener);

    timeline.setOptions({ items });

    expect(listener).not.toHaveBeenCalled();
  });

  it('stay controlled when other options are set', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a, b] });

    timeline.setOptions({ onItemsChange: () => undefined });
    timeline.transact(tx => tx.removeItem('a'));

    expect(timeline.getItem('a')).toBe(a);
  });

  it('keep a removed Item in the Selection until the owner passes the Items back', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a, b] });
    timeline.commands.select({ ids: ['a', 'b'] });

    timeline.transact(tx => tx.removeItem('a'));

    expect(timeline.state.selection.get().ids).toEqual(['a', 'b']);
  });

  it('take an Item out of the Selection when the owner passes the Items without it', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a, b] });
    timeline.commands.select({ ids: ['a', 'b'] });

    timeline.setOptions({ items: [b] });

    expect(timeline.state.selection.get().ids).toEqual(['b']);
  });

  it('win over default Items', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), items: [a], defaultItems: [b] });

    expect([...timeline.state.items.get().keys()]).toEqual(['a']);
  });
});

describe('uncontrolled Items', () => {
  it('are reported to onItemsChange as they are after a Transaction', () => {
    const onItemsChange = vi.fn<(items: AnyItem[], transaction: Transaction) => void>();
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      defaultItems: [a, b],
      onItemsChange,
    });

    const transaction = timeline.transact(tx => tx.updateItem('a', { start: 500 }));

    expect(onItemsChange).toHaveBeenCalledExactlyOnceWith([moved, b], transaction);
  });

  it('keep a Selection of ids that are no Items when a Transaction changes only Tracks', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      defaultSelection: { kind: 'item', ids: ['later'] },
    });

    timeline.transact(tx => tx.addTrack(audio));

    expect(timeline.state.selection.get().ids).toEqual(['later']);
  });

  it('are not reported to onItemsChange when a Transaction changes only Tracks', () => {
    const onItemsChange = vi.fn();
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      defaultItems: [a],
      defaultTracks: [video],
      onItemsChange,
    });

    timeline.transact(tx => tx.addTrack(audio));

    expect(onItemsChange).not.toHaveBeenCalled();
  });
});

describe('controlled Tracks', () => {
  it('stay as they are after a Transaction', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), tracks: [video] });

    timeline.transact(tx => tx.addTrack(audio));

    expect([...timeline.state.tracks.get().keys()]).toEqual(['video']);
  });

  it('are reported to onTracksChange as they would be after the Transaction', () => {
    const onTracksChange = vi.fn<(tracks: AnyTrack[], transaction: Transaction) => void>();
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      tracks: [video],
      onTracksChange,
    });

    const transaction = timeline.transact(tx => tx.addTrack(audio));

    expect(onTracksChange).toHaveBeenCalledExactlyOnceWith([video, audio], transaction);
  });

  it('are reported with an earlier Transaction that the owner did not answer yet', () => {
    const onTracksChange = vi.fn<(tracks: AnyTrack[], transaction: Transaction) => void>();
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      tracks: [video],
      onTracksChange,
    });
    const titles = { id: 'titles', order: orderBetween(audio.order) };

    timeline.transact(tx => tx.addTrack(audio));
    timeline.transact(tx => tx.addTrack(titles));

    expect(onTracksChange.mock.lastCall?.[0]).toEqual([video, audio, titles]);
  });

  it('change when the owner passes the next Tracks back, and so do the visible Tracks', () => {
    const timeline = createTimeline<AnyItem, EditorPreset>({ plugins: editorPreset(), tracks: [video] });

    timeline.setOptions({ tracks: [video, audio] });

    expect(timeline.state.visibleTracks.get()).toEqual([
      { trackId: 'video', level: 1 },
      { trackId: 'audio', level: 1 },
    ]);
  });
});

describe('controlled Items with uncontrolled Tracks', () => {
  it('keep the Items of a removed Track until the owner passes the Items back', () => {
    const clip = { id: 'clip', start: 0, trackId: 'video' };
    const onItemsChange = vi.fn<(items: AnyItem[], transaction: Transaction) => void>();
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      items: [clip],
      defaultTracks: [video],
      onItemsChange,
    });

    const transaction = timeline.transact(tx => tx.removeTrack('video'));

    expect(timeline.state.tracks.get().size).toBe(0);
    expect(timeline.getItem('clip')).toBe(clip);
    expect(onItemsChange).toHaveBeenCalledExactlyOnceWith([], transaction);
  });
});

describe('an error in a change callback', () => {
  it('goes to onError, and the transaction event is still emitted', () => {
    const error = new Error('callback failed');
    const onError = vi.fn();
    const timeline = createTimeline<AnyItem, EditorPreset>({
      plugins: editorPreset(),
      defaultItems: [a],
      onError,
      onItemsChange: () => {
        throw error;
      },
    });
    const listener = vi.fn();
    timeline.on('transaction', listener);

    timeline.transact(tx => tx.removeItem('a'));

    expect(onError).toHaveBeenCalledExactlyOnceWith(error);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
