import { createTimeline, invertDiff, orderBetween, type Track } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const rows = (timeline: ReturnType<typeof createTimeline>) =>
  timeline.state.visibleTracks.get().map(track => track.trackId);

describe('the order of Tracks', () => {
  it('follows their order keys, not the order of the records', () => {
    const first = orderBetween();
    const second = orderBetween(first);
    const timeline = createTimeline({
      defaultTracks: [
        { id: 'b', order: second },
        { id: 'a', order: first },
      ],
    });

    expect(rows(timeline)).toEqual(['a', 'b']);
  });

  it('gives each default Track without a key one after the one before it', () => {
    const timeline = createTimeline({ defaultTracks: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] });
    const keys = [...timeline.state.tracks.get().values()].map(track => track.order ?? '');

    expect([keys.every(key => key !== ''), [...keys].sort((x, y) => Number(x > y) - Number(x < y))]).toEqual([
      true,
      keys,
    ]);
  });

  it('gives a Track that is added without a key one after the last of its siblings', () => {
    const timeline = createTimeline({ defaultTracks: [{ id: 'a' }, { id: 'b' }] });

    timeline.transact(tx => tx.addTrack({ id: 'c' }));

    expect(rows(timeline)).toEqual(['a', 'b', 'c']);
  });

  it('moves a Track by one new key', () => {
    const timeline = createTimeline({ defaultTracks: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] });
    const tracks = timeline.state.tracks.get();

    timeline.transact(tx =>
      tx.updateTrack('c', { order: orderBetween(tracks.get('a')?.order, tracks.get('b')?.order) }),
    );

    expect(rows(timeline)).toEqual(['a', 'c', 'b']);
  });

  it('gives a Track that moves to another parent a key after its new siblings', () => {
    const timeline = createTimeline({
      defaultTracks: [{ id: 'c' }, { id: 'group' }, { id: 'a', parentId: 'group' }, { id: 'b', parentId: 'group' }],
    });

    const moved = timeline.transact(tx => tx.updateTrack('c', { parentId: 'group' }));
    const after = rows(timeline);
    timeline.apply({ tracks: invertDiff(moved?.tracks ?? { added: {}, updated: {}, removed: {} }) });

    expect([after, rows(timeline)]).toEqual([
      ['group', 'a', 'b', 'c'],
      ['c', 'group', 'a', 'b'],
    ]);
  });

  it('puts a removed Track back in its place when the removal is undone', () => {
    const timeline = createTimeline({ defaultTracks: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] });
    const removed = timeline.transact(tx => tx.removeTrack('a'));

    timeline.apply({ tracks: invertDiff(removed?.tracks ?? { added: {}, updated: {}, removed: {} }) });

    expect(rows(timeline)).toEqual(['a', 'b', 'c']);
  });

  it('gives a default Track without a key one below the key of a later sibling, and keeps it there after an undo', () => {
    const timeline = createTimeline({ defaultTracks: [{ id: 'a' }, { id: 'b', order: orderBetween() }] });
    const removed = timeline.transact(tx => tx.removeTrack('a'));

    timeline.apply({ tracks: invertDiff(removed?.tracks ?? { added: {}, updated: {}, removed: {} }) });

    expect(rows(timeline)).toEqual(['a', 'b']);
  });

  it('gives a default Track without a key one between the keys of the siblings before and after it', () => {
    const first = orderBetween();
    const timeline = createTimeline({
      defaultTracks: [{ id: 'a', order: first }, { id: 'b' }, { id: 'c', order: orderBetween(first) }],
    });

    expect(rows(timeline)).toEqual(['a', 'b', 'c']);
  });

  it('keeps sibling Tracks with the same key in the order of their records', () => {
    const key = orderBetween();
    const timeline = createTimeline({
      defaultTracks: [
        { id: 'b', order: key },
        { id: 'a', order: key },
      ],
    });

    expect(rows(timeline)).toEqual(['b', 'a']);
  });

  it('gives a Track that moves under controlled siblings without keys no key, and puts it last', () => {
    let tracks: Track[] = [{ id: 'group' }, { id: 'a', parentId: 'group' }, { id: 'c' }];
    const timeline = createTimeline({
      tracks,
      onTracksChange: next => {
        tracks = next;
      },
    });

    timeline.transact(tx => tx.updateTrack('c', { parentId: 'group' }));
    timeline.setOptions({ tracks });

    expect([rows(timeline), tracks.at(-1)]).toEqual([['group', 'a', 'c'], { id: 'c', parentId: 'group' }]);
  });

  it('keeps the order of controlled Tracks without keys as the records have it, and writes no key into them', () => {
    const tracks: Track[] = [{ id: 'b' }, { id: 'a' }];
    const timeline = createTimeline({ tracks, onTracksChange: () => undefined });

    expect([rows(timeline), tracks]).toEqual([
      ['b', 'a'],
      [{ id: 'b' }, { id: 'a' }],
    ]);
  });

  it('adds a Track after controlled siblings without keys, and gives it no key', () => {
    let tracks: Track[] = [{ id: 'b' }, { id: 'a' }];
    const timeline = createTimeline({
      tracks,
      onTracksChange: next => {
        tracks = next;
      },
    });

    timeline.transact(tx => tx.addTrack({ id: 'c' }));
    timeline.setOptions({ tracks });

    expect([rows(timeline), tracks.at(-1)]).toEqual([['b', 'a', 'c'], { id: 'c' }]);
  });

  it('throws for an order that is no key', () => {
    expect(() => createTimeline({ defaultTracks: [{ id: 'a', order: 'a b' as never }] })).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    );
  });
});

describe('controlled Tracks', () => {
  it('throw for an order key that is not valid when they are passed again, and keep the Tracks as they were', () => {
    const timeline = createTimeline({ tracks: [{ id: 'a' }] });

    expect(() => timeline.setOptions({ tracks: [{ id: 'a', order: 'a b' as never }] })).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    );
    expect(timeline.state.tracks.get().get('a')?.order).toBeUndefined();
  });
});
