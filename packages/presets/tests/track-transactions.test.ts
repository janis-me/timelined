import { createTimeline, type Item, orderBetween, TimelinedError } from '@timelined/core';
import { type EditorPreset, editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';

const none = { added: {}, updated: {}, removed: {} };

// With order keys, so the Timeline does not give them new ones and they stay the same objects.
const video = { id: 'video', order: orderBetween() };
const audio = { id: 'audio', order: orderBetween(video.order) };
const music = { id: 'music', parentId: 'audio', order: orderBetween() };
const drums = { id: 'drums', parentId: 'music', order: orderBetween() };

const clip = { id: 'clip', start: 0, duration: 1000, trackId: 'video' };
const song = { id: 'song', start: 0, duration: 1000, trackId: 'music' };
const beat = { id: 'beat', start: 0, duration: 1000, trackId: 'drums' };

function timelineWithTracks() {
  return createTimeline<Item, EditorPreset>({
    plugins: editorPreset(),
    defaultTracks: [video, audio, music, drums],
    defaultItems: [clip, song, beat],
  });
}

describe('a Transaction', () => {
  it('adds a Track, which becomes a visible Track', () => {
    const timeline = timelineWithTracks();
    const titles = { id: 'titles', order: orderBetween(audio.order) };

    const transaction = timeline.transact(tx => tx.addTrack(titles));

    expect({ items: transaction?.items, tracks: transaction?.tracks }).toEqual({
      items: none,
      tracks: { added: { titles }, updated: {}, removed: {} },
    });
    expect(timeline.state.visibleTracks.get().at(-1)).toEqual({ trackId: 'titles', level: 1 });
  });

  it('updates a Track, so a collapsed Track hides the Tracks below it', () => {
    const timeline = timelineWithTracks();

    const transaction = timeline.transact(tx => tx.updateTrack('audio', { collapsed: true }));

    expect(transaction?.tracks.updated).toEqual({ audio: [audio, { ...audio, collapsed: true }] });
    expect(timeline.state.visibleTracks.get()).toEqual([
      { trackId: 'video', level: 1 },
      { trackId: 'audio', level: 1, expanded: false },
    ]);
  });

  it('returns null when a Track is updated to the values it has', () => {
    const timeline = timelineWithTracks();

    expect(timeline.transact(tx => tx.updateTrack('music', { parentId: 'audio' }))).toBeNull();
    expect(timeline.state.tracks.get().get('music')).toBe(music);
  });
});

describe('a Transaction that removes a Track', () => {
  it('also removes the Items of the Track', () => {
    const timeline = timelineWithTracks();

    const transaction = timeline.transact(tx => tx.removeTrack('video'));

    expect({ items: transaction?.items, tracks: transaction?.tracks }).toEqual({
      items: { added: {}, updated: {}, removed: { clip } },
      tracks: { added: {}, updated: {}, removed: { video } },
    });
    expect(timeline.getItem('clip')).toBeUndefined();
  });

  it('also removes every Track below it, with their Items', () => {
    const timeline = timelineWithTracks();

    const transaction = timeline.transact(tx => tx.removeTrack('audio'));

    expect(transaction?.tracks.removed).toEqual({ audio, music, drums });
    expect(transaction?.items.removed).toEqual({ song, beat });
  });

  it('also removes an Item that the same Transaction added to a Track it added and removed', () => {
    const timeline = timelineWithTracks();

    const transaction = timeline.transact(tx => {
      tx.addTrack({ id: 'titles' });
      tx.addItem({ id: 'title', start: 0, trackId: 'titles' });
      tx.removeTrack('titles');
    });

    expect(transaction).toBeNull();
    expect(timeline.getItem('title')).toBeUndefined();
  });

  it('takes its Items out of the Selection', () => {
    const timeline = timelineWithTracks();
    timeline.commands.select({ ids: ['clip', 'song'] });

    timeline.transact(tx => tx.removeTrack('video'));

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['song'] });
  });

  it('keeps the Items as they are when the Track had none', () => {
    const timeline = createTimeline<Item, EditorPreset>({
      plugins: editorPreset(),
      defaultTracks: [video],
      defaultItems: [song],
    });
    const items = timeline.state.items.get();

    timeline.transact(tx => tx.removeTrack('video'));

    expect(timeline.state.items.get()).toBe(items);
  });

  it('keeps an Item that the same Transaction moved to another Track', () => {
    const timeline = timelineWithTracks();

    const transaction = timeline.transact(tx => {
      tx.removeTrack('video');
      tx.updateItem('clip', { trackId: 'audio' });
    });

    expect(transaction?.items.removed).toEqual({});
    expect(timeline.getItem('clip')?.trackId).toBe('audio');
  });
});

describe('an error inside a Transaction', () => {
  it('has the code duplicate-id when a Track is added with an id that exists', () => {
    const timeline = timelineWithTracks();

    const add = () => timeline.transact(tx => tx.addTrack({ id: 'video' }));

    expect(add).toThrow(TimelinedError);
    expect(add).toThrow(expect.objectContaining({ code: 'duplicate-id' }));
  });

  it('has the code unknown-track when a Track that does not exist is updated', () => {
    const timeline = timelineWithTracks();

    const update = () => timeline.transact(tx => tx.updateTrack('missing', { collapsed: true }));

    expect(update).toThrow(expect.objectContaining({ code: 'unknown-track' }));
  });
});
