import { createTimeline, createView, type ViewOptions } from '@timelined/core';
import { describe, expect, it } from 'vitest';

/** A View that is 100 px wide at 0.125 px per time unit, so it shows 800 time units. The zoom is a power of two, so the values are exact. */
function measuredView(options: ViewOptions = {}, items: { id: string; start: number; duration?: number }[] = []) {
  const view = createView(createTimeline({ defaultItems: items }), { defaultViewport: { zoom: 0.125 }, ...options });
  view.setWidth(100);
  return view;
}

describe('the window of a View', () => {
  it('is null before the width is known', () => {
    const view = createView(createTimeline());

    expect(view.state.window.get()).toBeNull();
  });

  it('is the visible times with as many again on each side', () => {
    expect(measuredView().state.window.get()).toEqual({ start: -800, end: 1600 });
  });

  it('is the visible times with the overscan of the options, in widths of the View, on each side', () => {
    expect(measuredView({ overscan: 0.5 }).state.window.get()).toEqual({ start: -400, end: 1200 });
  });

  it('stays the same object while a pan keeps the visible times inside it', () => {
    const view = measuredView();
    const before = view.state.window.get();

    view.panBy(100);

    expect(view.state.window.get()).toBe(before);
  });

  it('moves to the visible times when a pan takes them past its end', () => {
    // 101 px are 808 time units, so the visible times end at 1608.
    const view = measuredView();

    view.panBy(101);

    expect(view.state.window.get()).toEqual({ start: 8, end: 2408 });
  });

  it('moves to the visible times when a pan takes them before its start', () => {
    const view = measuredView();

    view.panBy(-101);

    expect(view.state.window.get()).toEqual({ start: -1608, end: 792 });
  });

  it('follows a change of the zoom', () => {
    // At twice the zoom the View shows 400 time units.
    const view = measuredView();

    view.zoomBy(2);

    expect(view.state.window.get()).toEqual({ start: -400, end: 800 });
  });

  it('follows a change of the width', () => {
    const view = measuredView();

    view.setWidth(200);

    expect(view.state.window.get()).toEqual({ start: -1600, end: 3200 });
  });

  it('follows a controlled Viewport that the owner passes', () => {
    const view = measuredView({ viewport: { start: 0, zoom: 0.125 } });

    view.setOptions({ viewport: { start: 4000, zoom: 0.125 } });

    expect(view.state.window.get()).toEqual({ start: 3200, end: 5600 });
  });
});

// The window of these Views is from -800 to 1600.
describe('the visible Items of a Track', () => {
  it('are empty before the width is known', () => {
    const view = createView(createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 100 }] }));

    expect(view.visibleItems(undefined).get()).toEqual([]);
  });

  it('leave out an Item that starts after the window', () => {
    const view = measuredView({}, [
      { id: 'inside', start: 0, duration: 100 },
      { id: 'after', start: 1601, duration: 100 },
    ]);

    expect(view.visibleItems(undefined).get()).toEqual(['inside']);
  });

  it('leave out an Item that ends before the window', () => {
    const view = measuredView({}, [
      { id: 'before', start: -1000, duration: 199 },
      { id: 'inside', start: 0, duration: 100 },
    ]);

    expect(view.visibleItems(undefined).get()).toEqual(['inside']);
  });

  it('contain an Item that ends at the start of the window', () => {
    const view = measuredView({}, [{ id: 'touching', start: -1000, duration: 200 }]);

    expect(view.visibleItems(undefined).get()).toEqual(['touching']);
  });

  it('contain an Item that starts before the window and ends after it', () => {
    const view = measuredView({}, [{ id: 'long', start: -5000, duration: 10_000 }]);

    expect(view.visibleItems(undefined).get()).toEqual(['long']);
  });

  it('contain a Point at the end of the window', () => {
    const view = measuredView({}, [{ id: 'point', start: 1600 }]);

    expect(view.visibleItems(undefined).get()).toEqual(['point']);
  });

  it('stay the same list while a pan keeps the visible times inside the window', () => {
    const view = measuredView({}, [{ id: 'a', start: 0, duration: 100 }]);
    const before = view.visibleItems(undefined).get();

    view.panBy(100);

    expect(view.visibleItems(undefined).get()).toBe(before);
  });

  it('contain an Item that comes into the window', () => {
    const view = measuredView({}, [{ id: 'later', start: 2000, duration: 100 }]);

    view.panBy(101);

    expect(view.visibleItems(undefined).get()).toEqual(['later']);
  });
});

describe('the ticks of a View', () => {
  it('start at the start of the window, before the visible times', () => {
    expect(measuredView().state.ticks.get()[0]?.time).toBe(-800);
  });

  it('cover the window, so they do not change while a pan stays inside it', () => {
    const view = measuredView();
    // With a subscriber the ticks are cached, as they are when something renders them.
    view.state.ticks.subscribe(() => undefined);
    const before = view.state.ticks.get();

    view.panBy(100);

    expect(view.state.ticks.get()).toBe(before);
  });
});
