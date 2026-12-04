import { createTimeline, createView } from '@timelined/core';
import type { DragModifier } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';

/** Rounds the delta of a drag to a multiple of 100. */
const hundreds: DragModifier = {
  key: 'hundreds',
  modify: change => ({ change: { ...change, delta: Math.round(change.delta / 100) * 100 } }),
};

/**
 * At 1 px per time unit. `a` is selected, from 100 to 200, and `b` from 500 to 600. The snapping Plugin is not there,
 * unless a test adds it.
 */
function setup(modifiers: readonly DragModifier[], plugins = editorPreset({ snapping: false })) {
  const timeline = createTimeline({
    plugins,
    defaultItems: [
      { id: 'a', start: 100, duration: 100 },
      { id: 'b', start: 500, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
  });
  timeline.use({ name: 'modifiers', lists: { dragModifiers: modifiers } });
  const view = createView(timeline, { defaultViewport: { zoom: 1 } });
  view.setWidth(2000);
  const dragBy = (px: number, mod = false) => {
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 150 + px, trackIndex: 0, mod });
  };
  const shownStart = () => timeline.state.preview.get()?.items.get('a')?.start;
  return { timeline, view, dragBy, shownStart };
}

describe('a drag modifier', () => {
  it('changes the change of a drag before it is shown', () => {
    const { dragBy, shownStart } = setup([hundreds]);

    dragBy(130);

    expect(shownStart()).toBe(200);
  });

  it('gets the change, the Timeline, the View, the Items that move and the Mod key', () => {
    const modify = vi.fn<DragModifier['modify']>(change => ({ change }));
    const { timeline, view, dragBy } = setup([{ key: 'spy', modify }]);

    dragBy(30, true);

    expect(modify).toHaveBeenLastCalledWith(
      { kind: 'move', delta: 30, trackDelta: 0 },
      { timeline, view, items: [timeline.getItem('a')], mod: true },
    );
  });

  it('runs after the ones before it in the list, on the change they made', () => {
    const plusTen: DragModifier = {
      key: 'plus-ten',
      modify: change => ({ change: { ...change, delta: change.delta + 10 } }),
    };
    const { dragBy, shownStart } = setup([hundreds, plusTen]);

    dragBy(130);

    expect(shownStart()).toBe(210);
  });

  it('runs before the Constraints, which have the last word', () => {
    const { dragBy, shownStart } = setup([hundreds]);

    dragBy(-130);

    // The bounds Constraint keeps the Item at 0 or later.
    expect(shownStart()).toBe(0);
  });

  it('gives the snap of the Preview, which a later modifier that changes the change takes away', () => {
    const snap: DragModifier = { key: 'snap', modify: change => ({ change, snap: { time: 200, source: 'test' } }) };
    const kept = setup([snap]);
    const dropped = setup([snap, hundreds]);

    kept.dragBy(30);
    dropped.dragBy(30);

    expect([kept.timeline.state.preview.get()?.snap, dropped.timeline.state.preview.get()?.snap]).toEqual([
      { time: 200, source: 'test' },
      undefined,
    ]);
  });

  it('loses the snap of an earlier modifier when a later one changes the change in place', () => {
    const snap: DragModifier = { key: 'snap', modify: change => ({ change, snap: { time: 200, source: 'test' } }) };
    const inPlace: DragModifier = {
      key: 'in-place',
      modify: change => {
        change.delta = 100;
        return { change };
      },
    };
    const { timeline, dragBy } = setup([snap, inPlace]);

    dragBy(30);

    expect(timeline.state.preview.get()?.snap).toBeUndefined();
  });
});
