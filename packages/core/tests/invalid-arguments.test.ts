import { createTimeline, createView, frames, milliseconds, type ViewOptions } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const invalid = expect.objectContaining({ code: 'invalid-argument' });

const notFinite = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];

describe('zoomBy', () => {
  it.for([...notFinite, 0, -2])('throws for a factor of %s', factor => {
    const view = createView(createTimeline());

    expect(() => view.zoomBy(factor)).toThrow(invalid);
  });

  it.for(notFinite)('throws for an anchor of %s', anchor => {
    const view = createView(createTimeline());

    expect(() => view.zoomBy(2, anchor)).toThrow(invalid);
  });

  it('leaves the Viewport as it is when it throws', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.5 } });

    expect(() => view.zoomBy(Number.NaN)).toThrow();

    expect(view.state.viewport.get()).toEqual({ start: 0, zoom: 0.5 });
  });
});

describe('panBy', () => {
  it.for(notFinite)('throws for %s px', px => {
    const view = createView(createTimeline());

    expect(() => view.panBy(px)).toThrow(invalid);
  });
});

describe('setWidth', () => {
  it.for([...notFinite, -1])('throws for %s px', px => {
    const view = createView(createTimeline());

    expect(() => view.setWidth(px)).toThrow(invalid);
  });
});

const invalidViewOptions: [name: string, options: ViewOptions][] = [
  ['a default zoom of 0', { defaultViewport: { zoom: 0 } }],
  ['a default zoom that is not a number', { defaultViewport: { zoom: Number.NaN } }],
  ['a default start that is not finite', { defaultViewport: { start: Number.POSITIVE_INFINITY } }],
  ['a minimum zoom of 0', { minZoom: 0 }],
  ['a maximum zoom that is not a number', { maxZoom: Number.NaN }],
  ['a minimum zoom above the maximum zoom', { minZoom: 2, maxZoom: 1 }],
  ['a negative overscan', { overscan: -1 }],
  ['a tick distance of 0', { minTickPx: 0 }],
  ['a label distance of 0', { minLabelPx: 0 }],
  ['a controlled Viewport with a zoom of 0', { viewport: { start: 0, zoom: 0 } }],
  ['a controlled Viewport with a start that is not a number', { viewport: { start: Number.NaN, zoom: 1 } }],
];

describe('createView', () => {
  it.for(invalidViewOptions)('throws for %s', ([, options]) => {
    expect(() => createView(createTimeline(), options)).toThrow(invalid);
  });
});

describe('setOptions of a View', () => {
  it.for(invalidViewOptions)('throws for %s', ([, options]) => {
    const view = createView(createTimeline());

    expect(() => view.setOptions(options)).toThrow(invalid);
  });

  it('keeps the options it had when it throws', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.5 }, maxZoom: 1 });

    expect(() => view.setOptions({ maxZoom: Number.NaN })).toThrow();
    view.zoomBy(4);

    expect(view.state.viewport.get().zoom).toBe(1);
  });
});

describe('frames', () => {
  it.for([0, -30, 29.97, Number.NaN])('throws for %s frames per second', fps => {
    expect(() => frames({ fps })).toThrow(invalid);
  });
});

describe('the ticks of a TimeModel', () => {
  const request = { start: 0, end: 1000, zoom: 0.1, minTickPx: 8, minLabelPx: 60 };

  it.for([
    ['a zoom of 0', { zoom: 0 }],
    ['a zoom that is not a number', { zoom: Number.NaN }],
    ['a start that is not finite', { start: Number.NEGATIVE_INFINITY }],
    ['an end that is not finite', { end: Number.POSITIVE_INFINITY }],
    ['an end before the start', { start: 10, end: 0 }],
    ['a tick distance of 0', { minTickPx: 0 }],
    ['a label distance of 0', { minLabelPx: 0 }],
  ] as const)('throw for %s', ([, part]) => {
    expect(() => milliseconds().ticks({ ...request, ...part })).toThrow(invalid);
  });
});

const invalidItems: [name: string, item: { id: string; start: number; duration?: number }][] = [
  ['a start that is not a number', { id: 'a', start: Number.NaN }],
  ['a start that is not finite', { id: 'a', start: Number.POSITIVE_INFINITY }],
  ['a negative duration', { id: 'a', start: 0, duration: -1 }],
  ['a duration that is not a number', { id: 'a', start: 0, duration: Number.NaN }],
];

describe('an Item with a time that makes no sense', () => {
  it.for(invalidItems)('makes createTimeline throw for %s in the default Items', ([, item]) => {
    expect(() => createTimeline({ defaultItems: [item] })).toThrow(invalid);
  });

  it.for(invalidItems)('makes setOptions throw for %s in the controlled Items', ([, item]) => {
    const timeline = createTimeline({ items: [{ id: 'b', start: 0 }] });

    expect(() => timeline.setOptions({ items: [item] })).toThrow(invalid);
  });

  it.for(invalidItems)('makes addItem throw for %s', ([, item]) => {
    const timeline = createTimeline();

    expect(() => timeline.transact(tx => tx.addItem(item))).toThrow(invalid);
  });

  it.for(invalidItems)('makes updateItem throw for %s', ([, { start, duration }]) => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 100 }] });

    expect(() =>
      timeline.transact(tx => tx.updateItem('a', duration === undefined ? { start } : { start, duration })),
    ).toThrow(invalid);
  });
});

describe('an invalid updateItem whose error the writer catches', () => {
  it('leaves the Item as it was when the Transaction commits', () => {
    const item = { id: 'a', start: 0, duration: 100 };
    const timeline = createTimeline({ defaultItems: [item] });

    timeline.transact(tx => {
      try {
        tx.updateItem('a', { start: Number.NaN });
      } catch {
        // The writer goes on with its other changes.
      }
      tx.addItem({ id: 'b', start: 500, duration: 100 });
    });

    expect(timeline.getItem('a')).toBe(item);
  });
});

describe('a zoom whose result is not a finite number above 0', () => {
  it('throws when the zoom would become too large to hold', () => {
    const view = createView(createTimeline());
    view.zoomBy(2 ** 1000);

    expect(() => view.zoomBy(2 ** 1000)).toThrow(invalid);
  });
});

describe('the ticks of a TimeModel at a zoom that no step is wide enough for', () => {
  it('throw', () => {
    const request = { start: 0, end: 1000, zoom: 1e-320, minTickPx: 8, minLabelPx: 60 };

    expect(() => milliseconds().ticks(request)).toThrow(invalid);
  });
});

describe('timeToPx', () => {
  it.for(notFinite)('throws for a time of %s', time => {
    const view = createView(createTimeline());

    expect(() => view.timeToPx(time)).toThrow(invalid);
  });
});

describe('queryRange', () => {
  it.for([
    ['a start that is not a number', Number.NaN, 0],
    ['an end that is not a number', 0, Number.NaN],
    ['a start after the end', 900, 100],
  ] as const)('throws for %s', ([, start, end]) => {
    expect(() => createTimeline().queryRange(undefined, start, end)).toThrow(invalid);
  });
});

describe('the message of the error', () => {
  it('names the argument, what it has to be and what it is', () => {
    const view = createView(createTimeline());

    expect(() => view.panBy(Number.NaN)).toThrow('The px of a pan has to be a finite number, and is NaN.');
  });
});

describe('a value at the edge of what is allowed', () => {
  it('is accepted as a width of 0', () => {
    expect(() => createView(createTimeline()).setWidth(0)).not.toThrow();
  });

  it('is accepted as an overscan of 0', () => {
    expect(() => createView(createTimeline(), { overscan: 0 })).not.toThrow();
  });

  it('is accepted as a minimum zoom equal to the maximum zoom', () => {
    expect(() => createView(createTimeline(), { defaultViewport: { zoom: 1 }, minZoom: 1, maxZoom: 1 })).not.toThrow();
  });

  it('is accepted as a maximum zoom of Infinity, which means no limit', () => {
    expect(() => createView(createTimeline(), { maxZoom: Number.POSITIVE_INFINITY })).not.toThrow();
  });

  it('is accepted as a duration of 0', () => {
    expect(() => createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 0 }] })).not.toThrow();
  });
});
