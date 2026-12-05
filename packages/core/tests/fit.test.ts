import { createTimeline, createView, type Item } from '@timelined/core';
import { describe, expect, it } from 'vitest';

/** A View 1000 px wide over `items`. */
function setup(items: Item[] = [], options: Parameters<typeof createView>[1] = {}) {
  const view = createView(createTimeline({ defaultItems: items }), { defaultViewport: { zoom: 1 }, ...options });
  view.setWidth(1000);
  return view;
}

const clips: Item[] = [
  { id: 'a', start: 1000, duration: 500 },
  { id: 'b', start: 3000, duration: 1000 },
  { id: 'marker', start: 5000 },
];

describe('setVisibleRange', () => {
  it('zooms and pans so that the View shows the times from start to end', () => {
    const view = setup();

    view.setVisibleRange(2000, 6000);

    expect(view.state.viewport.get()).toEqual({ start: 2000, zoom: 0.25 });
  });

  it('keeps the zoom limits, from the start of the range', () => {
    const view = setup([], { maxZoom: 0.5 });

    view.setVisibleRange(0, 100);

    expect(view.state.viewport.get()).toEqual({ start: 0, zoom: 0.5 });
  });

  it('does nothing before the width is measured', () => {
    const view = createView(createTimeline(), { defaultViewport: { start: 0, zoom: 1 } });

    view.setVisibleRange(2000, 6000);

    expect(view.state.viewport.get()).toEqual({ start: 0, zoom: 1 });
  });

  it('throws for a range so long or so short that no zoom shows it', () => {
    const invalid = expect.objectContaining({ code: 'invalid-argument' });

    expect(() => setup().setVisibleRange(-1e308, 1e308)).toThrow(invalid);
    expect(() => setup().setVisibleRange(0, Number.MIN_VALUE)).toThrow(invalid);
  });

  it('throws for an end that is not after the start', () => {
    expect(() => setup().setVisibleRange(10, 10)).toThrow(expect.objectContaining({ code: 'invalid-argument' }));
  });
});

describe('zoomToFit', () => {
  it('shows every Item, from the first start to the last end', () => {
    const view = setup(clips);

    view.zoomToFit();

    expect(view.state.viewport.get()).toEqual({ start: 1000, zoom: 0.25 });
  });

  it('leaves room of `padding` px on each side', () => {
    const view = setup(clips);

    view.zoomToFit({ padding: 100 });

    // 4000 time units in 800 px, and 100 px before the first start.
    expect(view.state.viewport.get()).toEqual({ start: 500, zoom: 0.2 });
  });

  it('keeps the zoom for Items that are all at one time, and shows them after the padding', () => {
    const view = setup([{ id: 'marker', start: 5000 }], { defaultViewport: { start: 0, zoom: 0.5 } });

    view.zoomToFit({ padding: 100 });

    expect(view.state.viewport.get()).toEqual({ start: 4800, zoom: 0.5 });
  });

  it('does nothing without Items', () => {
    const view = setup([], { defaultViewport: { start: 0, zoom: 1 } });

    view.zoomToFit();

    expect(view.state.viewport.get()).toEqual({ start: 0, zoom: 1 });
  });
});

describe('the extent of a View', () => {
  it('is from the first start to the last end of the Items, with the visible times when they reach further', () => {
    const view = setup(clips, { defaultViewport: { start: 0, zoom: 1 } });

    // The View shows 0 to 1000, before the first Item.
    expect(view.state.extent.get()).toEqual({ start: 0, end: 5000 });
  });

  it('follows the Items', () => {
    const view = setup(clips, { defaultViewport: { start: 2000, zoom: 1 } });

    view.timeline.transact(tx => tx.updateItem('marker', { start: 9000 }));

    expect(view.state.extent.get()).toEqual({ start: 1000, end: 9000 });
  });

  it('is the visible times without Items', () => {
    expect(setup([], { defaultViewport: { start: 200, zoom: 1 } }).state.extent.get()).toEqual({
      start: 200,
      end: 1200,
    });
  });

  it('is null before the width is measured', () => {
    expect(createView(createTimeline({ defaultItems: clips })).state.extent.get()).toBeNull();
  });
});
