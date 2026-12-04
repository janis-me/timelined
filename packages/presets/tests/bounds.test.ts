import { createTimeline } from '@timelined/core';
import type { Constraint } from '@timelined/plugins';
import { boundsConstraint } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';
import type { PresetOptions } from './fixtures/options';

/** `a` from 100 to 200, selected. */
function setup({ plugins = editorPreset(), ...options }: PresetOptions = {}) {
  return createTimeline({
    defaultItems: [{ id: 'a', start: 100, duration: 100 }],
    defaultSelection: { kind: 'item', ids: ['a'] },
    ...options,
    plugins,
  });
}

const withBounds = (bounds: Parameters<typeof boundsConstraint>[0]) => ({
  lists: {
    constraints: (defaults: readonly Constraint[]) => [
      ...defaults.filter(constraint => constraint.key !== 'bounds'),
      boundsConstraint(bounds),
    ],
  },
});

describe('the bounds of time', () => {
  it('keep a move from going before 0 by default', () => {
    const timeline = setup();

    timeline.commands.move({ delta: -500 });

    expect(timeline.getItem('a')?.start).toBe(0);
  });

  it('keep a resize of the start from going before 0 by default', () => {
    const timeline = setup();

    timeline.commands.resize({ edge: 'start', delta: -500 });

    expect(timeline.getItem('a')).toMatchObject({ start: 0, duration: 200 });
  });

  it('keep a move and a resize of the end from going past the end, when there is one', () => {
    const timeline = setup(withBounds({ end: 300 }));

    timeline.commands.move({ delta: 500 });
    const moved = timeline.getItem('a')?.start;
    timeline.commands.move({ delta: -100 });
    timeline.commands.resize({ edge: 'end', delta: 500 });

    expect([moved, timeline.getItem('a')]).toEqual([200, { id: 'a', start: 100, duration: 200 }]);
  });

  it('let an Item that is before the start already move later, but not earlier', () => {
    const timeline = setup({ defaultItems: [{ id: 'a', start: -50, duration: 100 }] });

    timeline.commands.move({ delta: -10 });
    const earlier = timeline.getItem('a')?.start;
    timeline.commands.move({ delta: 20 });

    expect([earlier, timeline.getItem('a')?.start]).toEqual([-50, -30]);
  });

  it('stop the whole group at the Item that reaches them first', () => {
    const timeline = setup({
      defaultItems: [
        { id: 'a', start: 100, duration: 100 },
        { id: 'b', start: 30, duration: 10 },
      ],
      defaultSelection: { kind: 'item', ids: ['a', 'b'] },
    });

    timeline.commands.move({ delta: -100 });

    expect([timeline.getItem('a')?.start, timeline.getItem('b')?.start]).toEqual([70, 0]);
  });

  it('allow negative times when the start is minus Infinity', () => {
    const timeline = setup(withBounds({ start: Number.NEGATIVE_INFINITY }));

    timeline.commands.move({ delta: -500 });

    expect(timeline.getItem('a')?.start).toBe(-400);
  });

  it('take an infinity of either sign as no bound', () => {
    const timeline = setup(withBounds({ start: Number.POSITIVE_INFINITY, end: Number.NEGATIVE_INFINITY }));

    timeline.commands.move({ delta: -500 });

    expect(timeline.getItem('a')?.start).toBe(-400);
  });

  it('keep the moving edge of an Item that is outside already from going past the other bound', () => {
    const timeline = setup({ defaultItems: [{ id: 'a', start: -50, duration: 100 }] });

    timeline.commands.resize({ edge: 'end', delta: -100 });

    expect(timeline.getItem('a')).toMatchObject({ start: -50, duration: 50 });
  });

  it('keep the start edge of an Item that is outside already from going past the end', () => {
    const timeline = setup({ ...withBounds({ end: 300 }), defaultItems: [{ id: 'a', start: 250, duration: 100 }] });

    timeline.commands.resize({ edge: 'start', delta: 80 });

    expect(timeline.getItem('a')).toMatchObject({ start: 300, duration: 50 });
  });

  it('throw for an end before the start', () => {
    expect(() => boundsConstraint({ start: 10, end: 5 })).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    );
  });
});

describe('boundsConstraint', () => {
  it('throws for a bound that is not a number', () => {
    expect(() => boundsConstraint({ start: Number.NaN })).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    );
  });

  it('throws for a bound that is not of the type number, also one that would convert to a number', () => {
    for (const start of ['10', null]) {
      expect(() => boundsConstraint({ start: start as never })).toThrow(
        expect.objectContaining({ code: 'invalid-argument' }),
      );
    }
  });
});
