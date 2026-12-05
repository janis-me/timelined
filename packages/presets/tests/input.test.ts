import { createTimeline, createView } from '@timelined/core';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';

function viewWithTwoItems() {
  const timeline = createTimeline({
    plugins: editorPreset(),
    defaultItems: [
      { id: 'a', start: 0, duration: 1000 },
      { id: 'b', start: 2000, duration: 1000 },
    ],
  });
  return { timeline, view: createView(timeline) };
}

describe('a click', () => {
  it('on an Item selects it', () => {
    const { timeline, view } = viewWithTwoItems();

    view.input({ type: 'click', target: { kind: 'item', id: 'a' }, x: 0 });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });

  it('on another Item replaces the Selection', () => {
    const { timeline, view } = viewWithTwoItems();
    view.input({ type: 'click', target: { kind: 'item', id: 'a' }, x: 0 });

    view.input({ type: 'click', target: { kind: 'item', id: 'b' }, x: 0 });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['b'] });
  });

  it('on the empty area clears the Selection', () => {
    const { timeline, view } = viewWithTwoItems();
    timeline.commands.select({ ids: ['a'] });

    view.input({ type: 'click', target: { kind: 'empty' }, x: 0 });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });

  it('on an Item selects it and leaves the Focus alone without the focus Plugin', () => {
    const timeline = createTimeline({
      plugins: editorPreset({ focus: false }),
      defaultItems: [{ id: 'a', start: 0, duration: 1000 }],
    });
    const view = createView(timeline);

    view.input({ type: 'click', target: { kind: 'item', id: 'a' }, x: 0 });

    expect([timeline.state.selection.get().ids, timeline.state.focus.get()]).toEqual([['a'], null]);
  });
});

describe('a pan input', () => {
  it('moves the Viewport by its px', () => {
    const view = createView(createTimeline({ plugins: editorPreset() }), { defaultViewport: { zoom: 0.125 } });

    view.input({ type: 'pan', px: 100 });

    expect(view.state.viewport.get().start).toBe(800);
  });
});

describe('a zoom input', () => {
  it('doubles the zoom for a delta of -100', () => {
    const view = createView(createTimeline({ plugins: editorPreset() }), { defaultViewport: { zoom: 0.125 } });

    view.input({ type: 'zoom', delta: -100, x: 0 });

    expect(view.state.viewport.get().zoom).toBe(0.25);
  });

  it('halves the zoom for a delta of 100', () => {
    const view = createView(createTimeline({ plugins: editorPreset() }), { defaultViewport: { zoom: 0.125 } });

    view.input({ type: 'zoom', delta: 100, x: 0 });

    expect(view.state.viewport.get().zoom).toBe(0.0625);
  });

  it('keeps the time under its x at the same px', () => {
    // The time 800 is at 100 px before, and 100 px after a start of 400.
    const view = createView(createTimeline({ plugins: editorPreset() }), { defaultViewport: { zoom: 0.125 } });

    view.input({ type: 'zoom', delta: -100, x: 100 });

    expect(view.state.viewport.get().start).toBe(400);
  });
});

describe('a click on the Ruler', () => {
  it('moves the Clock to the time at its px from the left edge of the Viewport', () => {
    // 100 px at 0.125 px per time unit are 800 time units after the start of 500.
    const timeline = createTimeline({ plugins: editorPreset() });
    const view = createView(timeline, { defaultViewport: { start: 500, zoom: 0.125 } });

    view.input({ type: 'click', target: { kind: 'ruler' }, x: 100 });

    expect(timeline.now()).toBe(1300);
  });
});

describe('pxToTime', () => {
  it('gives the time at a px from the left edge of the Viewport, also after a pan', () => {
    const view = createView(createTimeline({ plugins: editorPreset() }), { defaultViewport: { zoom: 0.125 } });
    view.panBy(50);

    expect(view.pxToTime(100)).toBe(1200);
  });

  it('throws for px that are not a number', () => {
    const view = createView(createTimeline({ plugins: editorPreset() }));

    expect(() => view.pxToTime(Number.NaN)).toThrow(expect.objectContaining({ code: 'invalid-argument' }));
  });
});

describe('a drag on the Ruler', () => {
  // 100 px at 0.125 px per time unit are 800 time units.
  function setup() {
    const timeline = createTimeline({ plugins: editorPreset() });
    const view = createView(timeline, { defaultViewport: { zoom: 0.125 } });
    return { timeline, view };
  }

  it('moves the Clock to the time under the pointer when it starts', () => {
    const { timeline, view } = setup();

    const started = view.input({ type: 'dragStart', target: { kind: 'ruler' }, x: 100, trackIndex: null });

    expect([started, timeline.now()]).toEqual([true, 800]);
  });

  it('moves the Clock with the pointer', () => {
    const { timeline, view } = setup();
    view.input({ type: 'dragStart', target: { kind: 'ruler' }, x: 100, trackIndex: null });

    view.input({ type: 'dragMove', x: 200, trackIndex: null });

    expect(timeline.now()).toBe(1600);
  });

  it('is over after its end: a later move does nothing', () => {
    const { timeline, view } = setup();
    view.input({ type: 'dragStart', target: { kind: 'ruler' }, x: 100, trackIndex: null });
    view.input({ type: 'dragEnd', cancelled: false });

    const moved = view.input({ type: 'dragMove', x: 200, trackIndex: null });

    expect([moved, timeline.now()]).toEqual([false, 800]);
  });

  it('leaves the Clock where it moved it when it ends cancelled', () => {
    const { timeline, view } = setup();
    view.input({ type: 'dragStart', target: { kind: 'ruler' }, x: 100, trackIndex: null });
    view.input({ type: 'dragMove', x: 200, trackIndex: null });

    view.input({ type: 'dragEnd', cancelled: true });

    expect(timeline.now()).toBe(1600);
  });
});

describe('a drag on the empty part of a lane', () => {
  it('does not start', () => {
    const view = createView(createTimeline({ plugins: editorPreset() }));

    expect(view.input({ type: 'dragStart', target: { kind: 'empty' }, x: 100, trackIndex: null })).toBe(false);
  });
});
