import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const item = { id: 'a', start: 1000, duration: 2000 };

describe('the layout of a View', () => {
  it('has its origin at the start of the Viewport at first', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 500, zoom: 0.125 } });

    expect(view.state.layout.get()).toEqual({ origin: 500, zoom: 0.125 });
  });

  it('stays the same object on a pan', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });
    const before = view.state.layout.get();

    view.panBy(50);

    expect(view.state.layout.get()).toBe(before);
  });

  it('moves its origin to the start of the Viewport when the zoom changes', () => {
    // A zoom around 100 px moves the start to 400.
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    view.zoomBy(2, 100);

    expect(view.state.layout.get()).toEqual({ origin: 400, zoom: 0.25 });
  });

  it('keeps its origin while the Viewport is 50,000 px away from it', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 1 } });

    view.panBy(50_000);

    expect(view.state.layout.get().origin).toBe(0);
  });

  it('moves its origin to the start of the Viewport when that is more than 50,000 px away', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 1 } });

    view.panBy(50_001);

    expect(view.state.layout.get().origin).toBe(50_001);
  });

  it('follows a controlled Viewport that the owner passes with another zoom', () => {
    const view = createView(createTimeline(), { viewport: { start: 0, zoom: 0.125 } });

    view.setOptions({ viewport: { start: 800, zoom: 0.25 } });

    expect(view.state.layout.get()).toEqual({ origin: 800, zoom: 0.25 });
  });
});

describe('the offset of a View', () => {
  it('is 0 at first', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 500 } });

    expect(view.state.offset.get()).toBe(0);
  });

  it('is the px from the left edge of the Viewport to the origin, which is negative after a pan to later times', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    view.panBy(50);

    expect(view.state.offset.get()).toBe(-50);
  });

  it('is rounded to a whole px', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    view.panBy(50.4);

    expect(view.state.offset.get()).toBe(-50);
  });

  it('is 0 again after the origin moved', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });
    view.panBy(50);

    view.zoomBy(2);

    expect(view.state.offset.get()).toBe(0);
  });
});

describe('the geometry of an Item', () => {
  it('is measured from the origin of the layout, so it stays the same on a pan', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    view.panBy(50);

    expect(view.geometry(item)).toEqual({ x: 125, width: 250 });
  });

  it('is measured from the new origin after the zoom changed', () => {
    // The origin is at 400, and the Item starts 600 time units after it.
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    view.zoomBy(2, 100);

    expect(view.geometry(item)).toEqual({ x: 150, width: 500 });
  });
});

describe('timeToPx', () => {
  it('gives the px from the left edge of the Viewport, also after a pan', () => {
    // The pan moves the Viewport to 400, and the time 1000 is 600 time units after that.
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    view.panBy(50);

    expect(view.timeToPx(1000)).toBe(75);
  });
});

describe('timeToLayoutPx', () => {
  it('gives the px from the origin of the layout, which stay the same on a pan', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    view.panBy(50);

    expect(view.timeToLayoutPx(1000)).toBe(125);
  });

  it.for([Number.NaN, Number.POSITIVE_INFINITY])('throws for a time of %s', time => {
    const view = createView(createTimeline());

    expect(() => view.timeToLayoutPx(time)).toThrow(expect.objectContaining({ code: 'invalid-argument' }));
  });
});
