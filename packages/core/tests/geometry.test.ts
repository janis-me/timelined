import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it } from 'vitest';

describe('the Viewport', () => {
  it('starts at time 0 with a zoom of 0.1 px per time unit', () => {
    const view = createView(createTimeline());

    expect(view.state.viewport.get()).toEqual({ start: 0, zoom: 0.1 });
  });

  it('starts with the default start and zoom of the options', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 500, zoom: 2 } });

    expect(view.state.viewport.get()).toEqual({ start: 500, zoom: 2 });
  });
});

describe('the geometry of an Item', () => {
  it('puts a Span at its start and gives it the width of its duration, both times the zoom', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 } });

    expect(view.geometry({ id: 'a', start: 1000, duration: 2000 })).toEqual({ x: 100, width: 200 });
  });

  it('is measured from the start of the Viewport', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 500, zoom: 0.1 } });

    expect(view.geometry({ id: 'a', start: 1000, duration: 2000 })).toEqual({ x: 50, width: 200 });
  });

  it('gives an Item before the start of the Viewport a negative x', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 500, zoom: 0.1 } });

    expect(view.geometry({ id: 'a', start: 0, duration: 100 })).toEqual({ x: -50, width: 10 });
  });

  it('gives a Point a width of 0', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 } });

    expect(view.geometry({ id: 'a', start: 1000 })).toEqual({ x: 100, width: 0 });
  });

  it('rounds each edge to a whole pixel, so two Spans that touch in time share an edge', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.0333 } });

    // The edges are at 0, 33.3 and 83.25 px.
    expect(view.geometry({ id: 'a', start: 0, duration: 1000 })).toEqual({ x: 0, width: 33 });
    expect(view.geometry({ id: 'b', start: 1000, duration: 1500 })).toEqual({ x: 33, width: 50 });
  });
});

describe('timeToPx', () => {
  it('gives the px of a time from the left edge of the Viewport, rounded', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 500, zoom: 0.1 } });

    expect(view.timeToPx(1004)).toBe(50);
  });
});
