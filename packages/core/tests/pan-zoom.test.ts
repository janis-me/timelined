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

  it('moves the start back for negative px, also before time 0', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    view.panBy(-100);

    expect(view.state.viewport.get().start).toBe(-800);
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
