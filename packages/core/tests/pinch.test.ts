import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

// The zooms are powers of two, so the expected values are exact. At 0.125 px per time unit and a start of 500, the time
// 1300 is at 100 px.
function pinchAt100() {
  const view = createView(createTimeline(), { defaultViewport: { start: 500, zoom: 0.125 } });
  view.input({ type: 'pinchStart', x: 100 });
  return view;
}

describe('a pinch', () => {
  it('multiplies the zoom by how much further apart the fingers are than at its start', () => {
    const view = pinchAt100();

    view.input({ type: 'pinchMove', x: 100, scale: 2 });

    expect(view.state.viewport.get().zoom).toBe(0.25);
  });

  it('keeps the time that was between the fingers at its start between them', () => {
    const view = pinchAt100();

    view.input({ type: 'pinchMove', x: 100, scale: 2 });

    expect(view.state.viewport.get()).toEqual({ start: 900, zoom: 0.25 });
  });

  it('pans with fingers that move together', () => {
    const view = pinchAt100();

    view.input({ type: 'pinchMove', x: 150, scale: 1 });

    expect(view.state.viewport.get()).toEqual({ start: 100, zoom: 0.125 });
  });

  it('counts the scale from its start and not from the move before', () => {
    const view = pinchAt100();

    view.input({ type: 'pinchMove', x: 100, scale: 2 });
    view.input({ type: 'pinchMove', x: 100, scale: 4 });

    expect(view.state.viewport.get().zoom).toBe(0.5);
  });

  it('stops at the maximum zoom, and zooms out again as soon as the fingers come closer than that', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 }, maxZoom: 0.25 });
    view.input({ type: 'pinchStart', x: 100 });

    view.input({ type: 'pinchMove', x: 100, scale: 4 });
    view.input({ type: 'pinchMove', x: 100, scale: 1.5 });

    expect(view.state.viewport.get().zoom).toBe(0.1875);
  });

  it('does not notify for a move that changes nothing', () => {
    const view = pinchAt100();
    const listener = vi.fn();
    view.state.viewport.subscribe(listener);

    view.input({ type: 'pinchMove', x: 100, scale: 1 });

    expect(listener).not.toHaveBeenCalled();
  });

  it('is over after its end: a move then does nothing', () => {
    const view = pinchAt100();
    view.input({ type: 'pinchEnd' });

    const handled = view.input({ type: 'pinchMove', x: 100, scale: 2 });

    expect([handled, view.state.viewport.get().zoom]).toEqual([false, 0.125]);
  });

  it('throws for a scale that is not above 0', () => {
    const view = pinchAt100();

    expect(() => view.input({ type: 'pinchMove', x: 100, scale: 0 })).toThrow('The scale of a pinch');
  });

  it('throws and keeps the Viewport for a scale that takes the zoom down to 0', () => {
    const view = pinchAt100();

    expect(() => view.input({ type: 'pinchMove', x: 100, scale: Number.MIN_VALUE })).toThrow('The zoom after a pinch');
    expect(view.state.viewport.get()).toEqual({ start: 500, zoom: 0.125 });
  });

  it('throws and keeps the Viewport for a scale that takes the zoom past the largest number', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 500, zoom: 4 } });
    view.input({ type: 'pinchStart', x: 100 });

    expect(() => view.input({ type: 'pinchMove', x: 100, scale: Number.MAX_VALUE })).toThrow('The zoom after a pinch');
    expect(view.state.viewport.get()).toEqual({ start: 500, zoom: 4 });
  });

  it('takes the minimum zoom for a scale that would take the zoom down to 0', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 }, minZoom: 0.0625 });
    view.input({ type: 'pinchStart', x: 100 });

    view.input({ type: 'pinchMove', x: 100, scale: Number.MIN_VALUE });

    expect(view.state.viewport.get().zoom).toBe(0.0625);
  });
});

describe('a move of a pinch that did not start', () => {
  it('does nothing', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    const handled = view.input({ type: 'pinchMove', x: 100, scale: 2 });

    expect([handled, view.state.viewport.get().zoom]).toEqual([false, 0.125]);
  });
});
