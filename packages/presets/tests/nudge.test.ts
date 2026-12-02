import { createTimeline, createView, frames, type ViewOptions } from '@timelined/core';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';
import type { PresetOptions } from './fixtures/options';

const invalid = expect.objectContaining({ code: 'invalid-argument' });
const noMods = { shift: false, alt: false, mod: false, repeat: false };

/** Milliseconds at 0.1 px per ms. `a` is selected and has the Focus, `b` is not selected. */
function setup({ plugins = editorPreset(), ...options }: PresetOptions = {}, viewOptions: ViewOptions = {}) {
  const timeline = createTimeline({
    defaultItems: [
      { id: 'a', start: 130, duration: 100 },
      { id: 'b', start: 1000, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
    ...options,
    plugins,
  });
  timeline.commands.focus({ id: 'a' });
  const view = createView(timeline, { defaultViewport: { zoom: 0.1 }, ...viewOptions });
  view.setWidth(1000);
  const ticks = view.state.ticks.get();
  const [first, second] = ticks;
  const majors = ticks.filter(tick => tick.level === 'major');
  /** The distance of two ticks, and of two major ticks, at this zoom. */
  const minor = (second?.time ?? 0) - (first?.time ?? 0);
  const major = (majors[1]?.time ?? 0) - (majors[0]?.time ?? 0);
  const press = (key: string, mods: Partial<typeof noMods> = {}): boolean =>
    view.input({ type: 'key', key, ...noMods, ...mods });
  return { timeline, view, minor, major, press };
}

describe('a key step of a View with the milliseconds TimeModel', () => {
  it('goes to the next line of the grid', () => {
    const { view, minor } = setup();

    expect(view.stepFrom(minor * 1.3, 'later')).toBe(minor * 2);
  });

  it('goes to the line before', () => {
    const { view, minor } = setup();

    expect(view.stepFrom(minor * 1.3, 'earlier')).toBe(minor);
  });

  it('goes one whole line on from a time on a line', () => {
    const { view, minor } = setup();

    expect(view.stepFrom(minor * 2, 'later')).toBe(minor * 3);
  });

  it('goes to the next major line as a large step', () => {
    const { view, major } = setup();

    expect(view.stepFrom(major * 1.3, 'later', true)).toBe(major * 2);
  });

  it('is never smaller as a large step than as a small one, also when the View has too few major ticks', () => {
    const { view } = setup();

    view.setWidth(10);

    expect(view.stepFrom(0, 'later', true)).toBeGreaterThanOrEqual(view.stepFrom(0, 'later'));
  });

  it('follows the zoom, because the grid does', () => {
    const { view, minor } = setup();

    view.zoomBy(10);

    expect(view.stepFrom(0, 'later')).toBeLessThan(minor);
  });
});

describe('a key step of a View with the frames TimeModel', () => {
  it('is one frame, and ten as a large step, at every zoom', () => {
    const { view } = setup({ timeModel: frames({ fps: 30 }) });

    const steps = [view.stepFrom(7, 'later'), view.stepFrom(7, 'earlier', true)];
    view.zoomBy(10);

    expect([...steps, view.stepFrom(7, 'later')]).toEqual([8, -3, 8]);
  });
});

describe('the step options of a View', () => {
  it('set fixed steps in time units, which do not go to the grid', () => {
    const { view } = setup({}, { step: 5, largeStep: 50 });

    expect([view.stepFrom(7, 'later'), view.stepFrom(7, 'later', true)]).toEqual([12, 57]);
  });

  it('throw for a step that is not above 0', () => {
    expect(() => setup({}, { step: 0 })).toThrow(invalid);
  });
});

describe('the nudge Command', () => {
  it('moves the selected Items so that the Item with the Focus starts on the next line of the grid', () => {
    const { timeline, view, minor } = setup();
    const expected = view.stepFrom(130, 'later');

    timeline.run({ command: 'nudge', args: { direction: 'later' } }, view);

    expect([timeline.getItem('a')?.start, expected > 130, expected % minor]).toEqual([expected, true, 0]);
  });

  it('moves every selected Item by the same delta', () => {
    const { timeline, view } = setup();
    timeline.commands.select({ ids: ['a', 'b'] });
    const delta = view.stepFrom(130, 'later') - 130;

    timeline.run({ command: 'nudge', args: { direction: 'later' } }, view);

    expect(timeline.getItem('b')?.start).toBe(1000 + delta);
  });

  it('obeys the Constraints', () => {
    const { timeline, view } = setup({
      lists: { constraints: defaults => [...defaults, { key: 'frozen', apply: () => null }] },
    });

    timeline.run({ command: 'nudge', args: { direction: 'later' } }, view);

    expect(timeline.getItem('a')?.start).toBe(130);
  });

  it('moves by a step with a fraction', () => {
    const { timeline, view } = setup({}, { step: 0.25 });

    timeline.run({ command: 'nudge', args: { direction: 'later' } }, view);

    expect(timeline.getItem('a')?.start).toBe(130.25);
  });

  it('moves by the fixed step of the TimeModel when it is called without a View', () => {
    const { timeline } = setup({ timeModel: frames({ fps: 30 }) });

    timeline.commands.nudge({ direction: 'later', large: true });

    expect(timeline.getItem('a')?.start).toBe(140);
  });

  it('moves by one time unit without a View when the TimeModel has no fixed step', () => {
    const { timeline } = setup();

    timeline.commands.nudge({ direction: 'earlier' });

    expect(timeline.getItem('a')?.start).toBe(129);
  });

  it('does nothing and leaves the key to the page without a Selection', () => {
    const { timeline, view } = setup();
    timeline.commands.clearSelection();

    expect(timeline.run({ command: 'nudge', args: { direction: 'later' } }, view)).toBe(false);
  });
});

describe('the default Bindings for a nudge', () => {
  it('nudge later with Alt and ArrowRight, and earlier with Alt and ArrowLeft', () => {
    const { timeline, view, press } = setup();
    const later = view.stepFrom(130, 'later');

    press('ArrowRight', { alt: true });
    const afterLater = timeline.getItem('a')?.start;
    press('ArrowLeft', { alt: true });

    expect([afterLater, timeline.getItem('a')?.start]).toEqual([later, view.stepFrom(later, 'earlier')]);
  });

  it('take a large step with Shift', () => {
    const { timeline, view, press } = setup();
    const expected = view.stepFrom(130, 'later', true);

    press('ArrowRight', { alt: true, shift: true });

    expect(timeline.getItem('a')?.start).toBe(expected);
  });

  it('repeat while the key is held', () => {
    const { timeline, view, press } = setup();
    const twice = view.stepFrom(view.stepFrom(130, 'later'), 'later');

    press('ArrowRight', { alt: true });
    press('ArrowRight', { alt: true, repeat: true });

    expect(timeline.getItem('a')?.start).toBe(twice);
  });
});
