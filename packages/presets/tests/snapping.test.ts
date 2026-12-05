import { createTimeline, createView, type ListOption, type Plugin, type ViewOptions } from '@timelined/core';
import type { SnapContext, SnapSource } from '@timelined/plugins';
import { defaultSnapSources, gridSnap, itemsSnap, playheadSnap, snappingPlugin } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';

const invalid = expect.objectContaining({ code: 'invalid-argument' });

/**
 * At 1 px per time unit, so a px is a time unit. `a` is selected, on the first Track from 100 to 200. `b` is on the
 * second Track from 500 to 600. Only the edges of other Items are snapped to, unless `snapSources` says otherwise.
 */
function setup(
  snapSources: ListOption<SnapSource> = [itemsSnap()],
  { snapping = snappingPlugin(), viewOptions = {} }: { snapping?: Plugin | false; viewOptions?: ViewOptions } = {},
) {
  const timeline = createTimeline({
    plugins: editorPreset({ snapping }),
    defaultTracks: [{ id: 't1' }, { id: 't2' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 100, duration: 100 },
      { id: 'b', trackId: 't2', start: 500, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
    lists: { snapSources },
  });
  const view = createView(timeline, { defaultViewport: { zoom: 1 }, ...viewOptions });
  view.setWidth(2000);
  /** A drag on `a` from 150 px by `px`. `mod` is whether the Mod key is held during the move. */
  const dragBy = (px: number, target: 'item' | 'start' | 'end' = 'item', mod = false) => {
    view.input({
      type: 'dragStart',
      target: target === 'item' ? { kind: 'item', id: 'a' } : { kind: 'itemEdge', id: 'a', edge: target },
      x: 150,
      trackIndex: 0,
    });
    view.input({ type: 'dragMove', x: 150 + px, trackIndex: 0, mod });
  };
  const shown = () => timeline.state.preview.get()?.items.get('a');
  /** Where the Preview has the start of `a`. */
  const shownStart = () => shown()?.start;
  /** Where the Preview has the end of `a`. */
  const shownEnd = () => (shown()?.start ?? 0) + (shown()?.duration ?? 0);
  return { timeline, view, dragBy, shownStart, shownEnd };
}

describe('the default snap sources', () => {
  it('are the edges of Items, the Playhead and the grid, in that order', () => {
    expect(defaultSnapSources.map(source => source.key)).toEqual(['items', 'playhead', 'grid']);
  });
});

describe('a drag that moves Items', () => {
  it('snaps the end of an Item to an edge within 8 px', () => {
    const { dragBy, shownStart } = setup();

    dragBy(295);

    expect(shownStart()).toBe(400);
  });

  it('snaps the start of an Item too', () => {
    const { dragBy, shownStart } = setup();

    dragBy(405);

    expect(shownStart()).toBe(500);
  });

  it('does not snap to an edge that is further away than 8 px', () => {
    const { dragBy, shownStart } = setup();

    dragBy(290);

    expect(shownStart()).toBe(390);
  });

  it('measures the distance on screen, so it snaps from further away in time at a lower zoom', () => {
    const { dragBy, shownStart } = setup(undefined, { viewOptions: { defaultViewport: { zoom: 0.5 } } });

    // 144 px is 288 in time, which puts the end 12 before `b`: 6 px on screen.
    dragBy(144);

    expect(shownStart()).toBe(400);
  });

  it('snaps to the closest edge when several are within reach', () => {
    const { timeline, dragBy, shownStart } = setup();
    timeline.transact(tx => tx.addItem({ id: 'c', trackId: 't2', start: 497, duration: 1 }));

    dragBy(295);

    expect(shownStart()).toBe(397);
  });

  it('snaps to the time of the earlier source when two are equally close', () => {
    const { timeline, dragBy, shownStart } = setup([itemsSnap(), playheadSnap()]);
    // After a move by 295, the start of `a` is 5 after the Playhead and its end is 5 before the start of `b`.
    timeline.commands.seek({ time: 390 });

    dragBy(295);

    expect([shownStart(), timeline.state.preview.get()?.snap]).toEqual([400, { time: 500, source: 'items' }]);
  });

  it('does not snap to the edges of the Items that move', () => {
    const { timeline, dragBy, shownStart } = setup();
    timeline.commands.select({ ids: ['a', 'b'] });

    dragBy(295);

    expect(shownStart()).toBe(395);
  });

  it('keeps the delta a whole number when it snaps to a time with a fraction', () => {
    const { timeline, dragBy, shownStart } = setup([playheadSnap()]);
    timeline.commands.seek({ time: 302.4 });

    dragBy(200);

    expect(shownStart()).toBe(302);
  });
});

describe('the priority of a snap source', () => {
  it('lets the edge of an Item win over a closer grid line', () => {
    const { timeline, dragBy, shownStart, view } = setup([itemsSnap(), gridSnap()]);
    // After a move by 297, the end of `a` is at 497: 3 before the grid line at 500, and 4 after the end of `c`.
    timeline.transact(tx => {
      tx.removeItem('b');
      tx.addItem({ id: 'c', trackId: 't2', start: 492, duration: 1 });
    });

    dragBy(297);

    expect([
      view.state.ticks.get().some(tick => tick.time === 500),
      shownStart(),
      timeline.state.preview.get()?.snap,
    ]).toEqual([true, 393, { time: 493, source: 'items' }]);
  });

  it('lets the grid count when nothing of a higher priority is within reach', () => {
    const { timeline, dragBy } = setup([itemsSnap(), gridSnap()]);

    dragBy(40);

    expect(timeline.state.preview.get()?.snap?.source).toBe('grid');
  });

  it('is 0 without one, the same as that of the edges of Items, so the closer time wins', () => {
    const marker = { key: 'marker', candidates: () => [498] };
    const { dragBy, shownStart } = setup([itemsSnap(), marker]);

    dragBy(297);

    expect(shownStart()).toBe(398);
  });

  it('lets a higher one win over a closer time of a lower one', () => {
    const marker = { key: 'marker', priority: 1, candidates: () => [503] };
    const { dragBy, shownStart } = setup([itemsSnap(), marker]);

    dragBy(299);

    expect(shownStart()).toBe(403);
  });
});

describe('a drag of a very large Selection', () => {
  it('snaps without an error, also with more edges than a function call can take arguments', {
    timeout: 30_000,
  }, () => {
    const items = Array.from({ length: 150_000 }, (_, index) => ({ id: `i${index}`, start: index * 10, duration: 5 }));
    const timeline = createTimeline({
      plugins: editorPreset(),
      defaultItems: items,
      lists: { snapSources: [playheadSnap()] },
    });
    timeline.commands.selectAll();
    const view = createView(timeline, { defaultViewport: { zoom: 1 } });
    view.setWidth(1000);

    view.input({ type: 'dragStart', target: { kind: 'item', id: 'i0' }, x: 2, trackIndex: 0 });

    expect(() => view.input({ type: 'dragMove', x: 30, trackIndex: 0 })).not.toThrow();
  });
});

describe('a drag that resizes Items', () => {
  it('snaps the edge that moves', () => {
    const { dragBy, shownEnd } = setup();

    dragBy(296, 'end');

    expect(shownEnd()).toBe(500);
  });

  it('does not snap the edge that stays where it is', () => {
    const { timeline, dragBy, shownEnd } = setup();
    // Its end is 5 px from the start of `a`.
    timeline.transact(tx => tx.addItem({ id: 'c', trackId: 't2', start: 0, duration: 95 }));

    dragBy(50, 'end');

    expect(shownEnd()).toBe(250);
  });
});

describe('the snap of the Preview of a drag', () => {
  it('is the time that the drag snapped to, with the key of its source', () => {
    const { timeline, dragBy } = setup();

    dragBy(295);

    expect(timeline.state.preview.get()?.snap).toEqual({ time: 500, source: 'items' });
  });

  it('is null while the drag does not snap', () => {
    const { timeline, dragBy } = setup();

    dragBy(290);

    expect(timeline.state.preview.get()?.snap).toBeUndefined();
  });

  it('goes with the Preview when the cancel Command ends the drag, before the next input', () => {
    const { timeline, dragBy } = setup();
    dragBy(295);

    timeline.commands.cancel();

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('is where the edge is when the time it snapped to has a fraction', () => {
    const { timeline, dragBy } = setup([playheadSnap()]);
    timeline.commands.seek({ time: 302.4 });

    dragBy(200);

    expect(timeline.state.preview.get()?.snap).toEqual({ time: 302, source: 'playhead' });
  });

  it('goes with the Preview when the drag ends', () => {
    const { timeline, view, dragBy } = setup();
    dragBy(295);

    view.input({ type: 'dragEnd', cancelled: false });

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('is not there when a Constraint keeps the Items from reaching the time', () => {
    const { timeline, dragBy } = setup();
    timeline.setOptions({
      lists: {
        constraints: defaults => [
          ...defaults,
          { key: 'short', apply: p => (p.kind === 'split' ? p : { ...p, delta: Math.min(p.delta, 250) }) },
        ],
      },
    });

    dragBy(295);

    expect(timeline.state.preview.get()?.snap).toBeUndefined();
  });
});

describe('the snapping Plugin', () => {
  it('is what makes a drag snap: without it, a drag does not', () => {
    const { dragBy, shownStart } = setup(undefined, { snapping: false });

    dragBy(295);

    expect(shownStart()).toBe(395);
  });

  it('stops the snapping of a drag when it goes during the drag', () => {
    const { timeline, view, dragBy, shownStart } = setup();
    dragBy(295);

    timeline.setOptions({ plugins: editorPreset({ snapping: false }) });
    view.input({ type: 'dragMove', x: 446, trackIndex: 0 });

    expect(shownStart()).toBe(396);
  });

  it('sets the reach on screen with px', () => {
    const { dragBy, shownStart } = setup(undefined, { snapping: snappingPlugin({ px: 12 }) });

    dragBy(290);

    expect(shownStart()).toBe(400);
  });

  it('throws for a negative px', () => {
    expect(() => snappingPlugin({ px: -1 })).toThrow(invalid);
  });
});

describe('the snapSources option', () => {
  it('replaces the defaults with a list', () => {
    const { dragBy, shownStart } = setup([playheadSnap()]);

    dragBy(295);

    expect(shownStart()).toBe(395);
  });

  it('gives a function the defaults', () => {
    const given = vi.fn((defaults: readonly SnapSource[]) => defaults);

    setup(given).dragBy(10);

    expect(given).toHaveBeenCalledWith(defaultSnapSources);
  });

  it('takes a source of the app', () => {
    const markers: SnapSource = { key: 'markers', candidates: () => [1000] };
    const { dragBy, shownStart } = setup([markers]);

    dragBy(795);

    expect(shownStart()).toBe(900);
  });

  it('asks a source for the times around the edges that move, with the Items that move', () => {
    const candidates = vi.fn((_context: SnapContext) => []);
    const { timeline, view, dragBy } = setup([{ key: 'spy', candidates }]);

    dragBy(50);

    expect(candidates).toHaveBeenLastCalledWith({
      timeline,
      view,
      range: { start: 142, end: 258 },
      items: [timeline.getItem('a')],
    });
  });
});

describe('the built-in snap sources', () => {
  it('gridSnap gives the ticks of the View', () => {
    const { view, dragBy, shownStart } = setup([gridSnap()], { viewOptions: { defaultViewport: { zoom: 0.1 } } });
    const ticks = view.state.ticks.get().map(tick => tick.time);

    dragBy(3);

    expect(ticks).toContain(shownStart());
  });

  it('playheadSnap gives the current time', () => {
    const { timeline, dragBy, shownStart } = setup([playheadSnap()]);
    timeline.commands.seek({ time: 400 });

    dragBy(296);

    expect(shownStart()).toBe(400);
  });

  it('itemsSnap gives the edges of Items on every Track', () => {
    const { dragBy, shownStart } = setup([itemsSnap()]);

    dragBy(505);

    expect(shownStart()).toBe(600);
  });

  it('itemsSnap gives the time of a Point', () => {
    const { timeline, dragBy, shownStart } = setup([itemsSnap()]);
    timeline.transact(tx => tx.addItem({ id: 'p', trackId: 't2', start: 450 }));

    dragBy(345);

    expect(shownStart()).toBe(450);
  });

  it('snaps the time of a Point that moves', () => {
    const { timeline, view } = setup([itemsSnap()]);
    timeline.transact(tx => tx.addItem({ id: 'p', trackId: 't1', start: 300 }));

    view.input({ type: 'dragStart', target: { kind: 'item', id: 'p' }, x: 300, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 495, trackIndex: 0 });

    expect(timeline.state.preview.get()?.items.get('p')?.start).toBe(500);
  });
});

describe('the Mod key during a drag', () => {
  it('turns snapping off while it is held', () => {
    const { dragBy, shownStart } = setup();

    dragBy(295, 'item', true);

    expect(shownStart()).toBe(395);
  });

  it('stays held through a zoom during the drag, as with Cmd and the wheel', () => {
    // A zoom out around the pointer takes the View before time 0, which the default pan bounds would not allow.
    const { view, dragBy, shownStart } = setup(undefined, {
      viewOptions: { panBounds: { start: Number.NEGATIVE_INFINITY } },
    });
    dragBy(295, 'item', true);

    // Around the pointer, so the time under it stays, and a little out, so the edge of `b` stays in reach.
    view.zoomBy(0.98, 445);

    expect(shownStart()).toBe(395);
  });

  it('snaps again once it is released', () => {
    const { view, dragBy, shownStart } = setup();
    dragBy(295, 'item', true);

    view.input({ type: 'dragMove', x: 445, trackIndex: 0, mod: false });

    expect(shownStart()).toBe(400);
  });
});

describe('the sources option of the snapping Plugin', () => {
  it('replaces the default snap sources', () => {
    const timeline = createTimeline({ plugins: [snappingPlugin({ sources: [playheadSnap()] })] });

    expect(timeline.state.config.get().lists.snapSources?.map(source => source.key)).toEqual(['playhead']);
  });

  it('gets the default snap sources with a function, and returns the list to use', () => {
    const timeline = createTimeline({
      plugins: [snappingPlugin({ sources: defaults => defaults.filter(source => source.key !== 'grid') })],
    });

    expect(timeline.state.config.get().lists.snapSources?.map(source => source.key)).toEqual(
      defaultSnapSources.map(source => source.key).filter(key => key !== 'grid'),
    );
  });
});
