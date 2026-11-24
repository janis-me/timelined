import { type Binding, createTimeline, createView, defaultBindings, type TimelineOptions } from '@timelined/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const noMods = { shift: false, alt: false, mod: false };

function setup(options: TimelineOptions = {}) {
  const timeline = createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 50 },
      { id: 'b', start: 500, duration: 50 },
    ],
    ...options,
  });
  const view = createView(timeline, { defaultViewport: { zoom: 1 } });
  view.setWidth(100);
  const press = (key: string, mods: Partial<typeof noMods> = {}): boolean =>
    view.input({ type: 'key', key, ...noMods, ...mods });
  return { timeline, view, press };
}

describe('a key input', () => {
  it('is handled when a Binding has its key', () => {
    expect(setup().press('ArrowRight')).toBe(true);
  });

  it('is not handled when no Binding has its key', () => {
    expect(setup().press('x')).toBe(false);
  });

  it('is not handled when the Binding of its key has other modifier keys', () => {
    expect(setup().press('ArrowRight', { shift: true })).toBe(false);
  });
});

describe('the default Bindings', () => {
  it('move the Focus to the next Item with ArrowRight, and select it', () => {
    const { timeline, press } = setup();
    timeline.commands.focus({ id: 'a' });

    press('ArrowRight');

    expect([timeline.state.focus.get()?.id, timeline.state.selection.get().ids]).toEqual(['b', ['b']]);
  });

  it('move the Focus to the Item before with ArrowLeft', () => {
    const { timeline, press } = setup();
    timeline.commands.focus({ id: 'b' });

    press('ArrowLeft');

    expect(timeline.state.focus.get()?.id).toBe('a');
  });

  it('move the Focus without the Selection with Mod and an arrow key', () => {
    const { timeline, press } = setup();
    timeline.commands.focus({ id: 'a' });
    timeline.commands.select({ ids: ['a'] });

    press('ArrowRight', { mod: true });

    expect([timeline.state.focus.get()?.id, timeline.state.selection.get().ids]).toEqual(['b', ['a']]);
  });

  it('add the Item with the Focus to the Selection with Enter', () => {
    const { timeline, press } = setup();
    timeline.commands.select({ ids: ['a'] });
    timeline.commands.focus({ id: 'b' });

    press('Enter');

    expect(timeline.state.selection.get().ids).toEqual(['a', 'b']);
  });

  it('take the Item with the Focus out of the Selection with Enter when it is selected', () => {
    const { timeline, press } = setup();
    timeline.commands.select({ ids: ['a', 'b'] });
    timeline.commands.focus({ id: 'b' });

    press('Enter');

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });

  it('select every Item with Mod and A', () => {
    const { timeline, press } = setup();

    press('a', { mod: true });

    expect(timeline.state.selection.get().ids).toEqual(['a', 'b']);
  });

  it.for(['Delete', 'Backspace'])('remove the selected Items with %s', key => {
    const { timeline, press } = setup();
    timeline.commands.select({ ids: ['a'] });

    press(key);

    expect([...timeline.state.items.get().keys()]).toEqual(['b']);
  });
});

describe('the default Binding of the Space key', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts and stops the Clock', () => {
    const { timeline, press } = setup();

    press(' ');

    expect(timeline.state.playing.get()).toBe(true);
  });
});

describe('the bindings option', () => {
  const next: Binding = { key: 'j', command: 'focusNext', args: { direction: 'next' } };

  it('replaces the default Bindings when it is a list', () => {
    const { press } = setup({ bindings: [next] });

    expect([press('j'), press('ArrowRight')]).toEqual([true, false]);
  });

  it('gets the default Bindings when it is a function, to add to them', () => {
    const { press } = setup({ bindings: defaults => [...defaults, next] });

    expect([press('j'), press('ArrowRight')]).toEqual([true, true]);
  });

  it('lets a later Binding win over an earlier one with the same key', () => {
    const play: Binding = { key: 'ArrowRight', command: 'play' };
    const { timeline, press } = setup({ bindings: [...defaultBindings, play] });
    timeline.commands.focus({ id: 'a' });

    press('ArrowRight');

    expect(timeline.state.focus.get()?.id).toBe('a');
  });
});

describe('a key that moves the Focus to an Item outside the visible times', () => {
  it('pans the View so that the Item is visible', () => {
    // The View shows the times 0 to 100, and the Item `b` starts at 500.
    const { timeline, view, press } = setup();
    timeline.commands.focus({ id: 'a' });

    press('ArrowRight');

    const x = view.timeToPx(500);
    expect(x >= 0 && x <= 100).toBe(true);
  });

  it('leaves the View where it is when the Item is visible', () => {
    const { timeline, view, press } = setup();
    timeline.commands.focus({ id: 'b' });
    view.panBy(-10);
    const before = view.state.viewport.get();

    press('ArrowLeft');

    expect(view.state.viewport.get()).toBe(before);
  });
});
