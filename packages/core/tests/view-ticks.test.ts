import { createTimeline, createView, frames } from '@timelined/core';
import { describe, expect, it } from 'vitest';

function tickTimes(view: ReturnType<typeof createView>): number[] {
  return view.state.ticks.get().map(tick => tick.time);
}

// Without overscan the window is the visible times.
describe('the ticks of a View without overscan', () => {
  it('are empty before the width is known', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 }, overscan: 0 });

    expect(view.state.ticks.get()).toEqual([]);
  });

  it('cover the visible times', () => {
    // 100 px at 0.1 px per ms are 1000 ms.
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 }, overscan: 0 });

    view.setWidth(100);

    expect(tickTimes(view)).toEqual([0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
  });

  it('follow a pan', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 }, overscan: 0 });
    view.setWidth(100);

    view.panBy(50);

    expect(tickTimes(view)).toEqual([500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500]);
  });

  it('are at least minTickPx apart', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 }, overscan: 0, minTickPx: 20 });

    view.setWidth(100);

    expect(tickTimes(view)).toEqual([0, 200, 400, 600, 800, 1000]);
  });

  it('are major at least minLabelPx apart', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 }, overscan: 0, minLabelPx: 40 });

    view.setWidth(100);

    expect(
      view.state.ticks
        .get()
        .filter(tick => tick.level === 'major')
        .map(tick => tick.time),
    ).toEqual([0, 500, 1000]);
  });

  it('follow a minTickPx that is set with setOptions', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 }, overscan: 0 });
    view.setWidth(100);
    // With a subscriber the ticks are cached, so they only change when something notifies.
    view.state.ticks.subscribe(() => undefined);

    view.setOptions({ minTickPx: 20 });

    expect(tickTimes(view)).toEqual([0, 200, 400, 600, 800, 1000]);
  });

  it('come from the TimeModel of the Timeline', () => {
    // 40 px at 4 px per frame are 10 frames.
    const view = createView(createTimeline({ timeModel: frames({ fps: 30 }) }), {
      defaultViewport: { zoom: 4 },
      overscan: 0,
    });

    view.setWidth(40);

    expect(tickTimes(view)).toEqual([0, 2, 4, 6, 8, 10]);
  });
});

describe('the ticks of a View after a zoom', () => {
  it('are the same list while the window and the distance of the ticks stay the same, so a Ruler does not render again', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 } });
    view.setWidth(100);
    const before = view.state.ticks.get();

    view.zoomBy(1.05, 50);

    expect(view.state.ticks.get()).toBe(before);
  });

  it('are a new list when the zoom changes the distance of the ticks', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 } });
    view.setWidth(100);
    const before = tickTimes(view);

    view.zoomBy(4, 50);

    expect(tickTimes(view)).not.toEqual(before);
  });
});
