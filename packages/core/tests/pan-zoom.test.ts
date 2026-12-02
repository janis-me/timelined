import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

// The zooms are powers of two, so the expected values are exact.
describe('zoomBy', () => {
  it('multiplies the zoom by the factor', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    view.zoomBy(2);

    expect(view.state.viewport.get().zoom).toBe(0.25);
  });

  it('keeps the time at the left edge when no anchor is given', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 500, zoom: 0.125 } });

    view.zoomBy(2);

    expect(view.state.viewport.get().start).toBe(500);
  });

  it('keeps the time under the anchor at the same px', () => {
    // At 0.125 px per time unit the time 1300 is 100 px after the start of 500. At 0.25 it is 100 px after 900.
    const view = createView(createTimeline(), { defaultViewport: { start: 500, zoom: 0.125 } });

    view.zoomBy(2, 100);

    expect(view.state.viewport.get()).toEqual({ start: 900, zoom: 0.25 });
  });

  it('stops at the maximum zoom', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 }, maxZoom: 0.15625 });

    view.zoomBy(2);

    expect(view.state.viewport.get().zoom).toBe(0.15625);
  });

  it('stops at the minimum zoom', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 }, minZoom: 0.09375 });

    view.zoomBy(0.5);

    expect(view.state.viewport.get().zoom).toBe(0.09375);
  });

  it('keeps the time under the anchor when it stops at a limit', () => {
    // The zoom ends at 0.15625, where the time 800 is 100 px after a start of 160.
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 }, maxZoom: 0.15625 });

    view.zoomBy(2, 100);

    expect(view.state.viewport.get()).toEqual({ start: 160, zoom: 0.15625 });
  });

  it('does not notify when the zoom is already at the limit', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 }, maxZoom: 0.125 });
    const listener = vi.fn();
    view.state.viewport.subscribe(listener);

    view.zoomBy(2, 100);

    expect(listener).not.toHaveBeenCalled();
  });
});

describe('panBy', () => {
  it('moves the start by the px divided by the zoom', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 500, zoom: 0.125 } });

    view.panBy(100);

    expect(view.state.viewport.get()).toEqual({ start: 1300, zoom: 0.125 });
  });

  it('moves the start back for negative px', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 1000, zoom: 0.125 } });

    view.panBy(-100);

    expect(view.state.viewport.get().start).toBe(200);
  });

  it('does not notify for 0 px', () => {
    const view = createView(createTimeline());
    const listener = vi.fn();
    view.state.viewport.subscribe(listener);

    view.panBy(0);

    expect(listener).not.toHaveBeenCalled();
  });
});

describe('a default zoom outside the zoom limits', () => {
  it('starts at the maximum zoom when it is above it', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 2 }, maxZoom: 0.5 });

    expect(view.state.viewport.get().zoom).toBe(0.5);
  });

  it('starts at the minimum zoom when it is below it', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 }, minZoom: 0.5 });

    expect(view.state.viewport.get().zoom).toBe(0.5);
  });
});

describe('the pan bounds of a View', () => {
  /** A View 1000 px wide at 1 px per time unit, so it shows 1000 time units. */
  function viewWith(options: Parameters<typeof createView>[1] = {}) {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 1 }, ...options });
    view.setWidth(1000);
    return view;
  }
  const startOf = (view: ReturnType<typeof viewWith>) => view.state.viewport.get().start;

  it('keep a pan from going before time 0 by default', () => {
    const view = viewWith({ defaultViewport: { start: 50, zoom: 1 } });

    view.panBy(-100);

    expect(startOf(view)).toBe(0);
  });

  it('let a pan go before time 0 with a start of -Infinity', () => {
    const view = viewWith({ panBounds: { start: Number.NEGATIVE_INFINITY } });

    view.panBy(-100);

    expect(startOf(view)).toBe(-100);
  });

  it('keep the right edge from passing the end', () => {
    const view = viewWith({ panBounds: { end: 1500 } });

    view.panBy(800);

    expect(startOf(view)).toBe(500);
  });

  it('keep the start at the start bound when the bounds are shorter than what the View shows', () => {
    const view = viewWith({ panBounds: { start: 100, end: 600 } });

    view.panBy(300);

    expect(startOf(view)).toBe(100);
  });

  it('keep a zoom out at the left edge from going before the start', () => {
    const view = viewWith({ defaultViewport: { start: 10, zoom: 1 } });

    // Around the middle, which would move the left edge before 0.
    view.zoomBy(0.5, 500);

    expect(view.state.viewport.get()).toEqual({ start: 0, zoom: 0.5 });
  });

  it('hold for the Viewport to start with', () => {
    expect(startOf(viewWith({ defaultViewport: { start: -500, zoom: 1 } }))).toBe(0);
  });

  it('follow new bounds from setOptions at the next pan', () => {
    const view = viewWith();
    view.setOptions({ panBounds: { start: -200 } });

    view.panBy(-500);

    expect(startOf(view)).toBe(-200);
  });

  it('hold once the width is measured, for the Viewport to start with', () => {
    const view = createView(createTimeline(), {
      defaultViewport: { start: 1400, zoom: 1 },
      panBounds: { end: 1500 },
    });

    view.setWidth(1000);

    expect(view.state.viewport.get().start).toBe(500);
  });

  it('hold at once for new bounds from setOptions', () => {
    const view = viewWith({ defaultViewport: { start: 1000, zoom: 1 } });

    view.setOptions({ panBounds: { end: 1500 } });

    expect(startOf(view)).toBe(500);
  });

  it('leave a controlled Viewport as its owner gives it', () => {
    const view = viewWith({ viewport: { start: 1400, zoom: 1 }, panBounds: { end: 1500 } });

    view.setWidth(800);

    expect(startOf(view)).toBe(1400);
  });

  it('throw for a start of Infinity or an end of -Infinity, which no time can be in', () => {
    const invalid = expect.objectContaining({ code: 'invalid-argument' });

    expect(() => viewWith({ panBounds: { start: Number.POSITIVE_INFINITY } })).toThrow(invalid);
    expect(() => viewWith({ panBounds: { start: Number.NEGATIVE_INFINITY, end: Number.NEGATIVE_INFINITY } })).toThrow(
      invalid,
    );
  });

  it('throw for a start after the end', () => {
    expect(() => viewWith({ panBounds: { start: 10, end: 5 } })).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    );
  });
});
