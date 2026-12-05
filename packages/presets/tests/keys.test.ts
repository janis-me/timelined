import {
  type Binding,
  type CommandsOf,
  createTimeline,
  createView,
  type KeyMode,
  type KeyModeContext,
} from '@timelined/core';
import type { FocusCommands, PlaybackCommands } from '@timelined/plugins';
import { type EditorPreset, editorPreset } from '@timelined/presets';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PresetOptions } from './fixtures/options';

const noMods = { shift: false, alt: false, mod: false, repeat: false };

function setup({ plugins = editorPreset(), ...options }: PresetOptions = {}) {
  const timeline = createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 50 },
      { id: 'b', start: 500, duration: 50 },
    ],
    ...options,
    plugins,
  });
  const view = createView(timeline, { defaultViewport: { zoom: 1 } });
  view.setWidth(100);
  const press = (key: string, mods: Partial<typeof noMods & { code: string }> = {}): boolean =>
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
    expect(setup().press('Delete', { shift: true })).toBe(false);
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
  const next: Binding<FocusCommands> = { key: 'j', command: 'focusNext', args: { direction: 'next' } };

  it('replaces the default Bindings when it is a list', () => {
    const { press } = setup({ bindings: [next] });

    expect([press('j'), press('ArrowRight')]).toEqual([true, false]);
  });

  it('gets the default Bindings when it is a function, to add to them', () => {
    const { press } = setup({ bindings: defaults => [...defaults, next] });

    expect([press('j'), press('ArrowRight')]).toEqual([true, true]);
  });

  it('lets a later Binding win over an earlier one with the same key', () => {
    const play: Binding<PlaybackCommands> = { key: 'ArrowRight', command: 'play' };
    const { timeline, press } = setup({ bindings: defaults => [...defaults, play] });
    timeline.commands.focus({ id: 'a' });

    press('ArrowRight');

    expect(timeline.state.focus.get()?.id).toBe('a');
  });
});

describe('a Binding for the plus key', () => {
  it('matches the plus key', () => {
    const { press } = setup({ bindings: [{ key: '+', command: 'play' }] });

    expect(press('+')).toBe(true);
  });

  it('matches the plus key with Mod when it is written after Mod', () => {
    const { press } = setup({ bindings: [{ key: 'Mod++', command: 'play' }] });

    expect(press('+', { mod: true })).toBe(true);
  });
});

describe('a Binding for a letter', () => {
  it('does not match the letter with Shift', () => {
    const { press } = setup({ bindings: [{ key: 'a', command: 'selectAll' }] });

    expect(press('A', { shift: true })).toBe(false);
  });
});

describe('a key that repeats because it is held', () => {
  it('moves the Focus again when it is an arrow key', () => {
    const { timeline, press } = setup();
    timeline.commands.focus({ id: 'a' });

    press('ArrowRight', { repeat: true });

    expect(timeline.state.focus.get()?.id).toBe('b');
  });

  it('does not run the Command of another key again', () => {
    const { timeline, press } = setup();
    timeline.commands.select({ ids: ['a'] });
    timeline.commands.focus({ id: 'b' });

    press('Enter', { repeat: true });

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });

  it('is still handled, so that the browser does not act on it', () => {
    expect(setup().press('Enter', { repeat: true })).toBe(true);
  });
});

describe('the bindings option as a function', () => {
  it('is called once for several key presses', () => {
    const bindings = vi.fn((defaults: readonly Binding<CommandsOf<EditorPreset>>[]) => defaults);
    const { press } = setup({ bindings });

    press('ArrowRight');
    press('ArrowLeft');

    expect(bindings).toHaveBeenCalledOnce();
  });
});

describe('a key that moves the Focus to an Item outside the visible times', () => {
  it('pans the View so that the start of the Item is a quarter of the width from the left edge', () => {
    // The View shows the times 0 to 100, and the Item `b` starts at 500.
    const { timeline, view, press } = setup();
    timeline.commands.focus({ id: 'a' });

    press('ArrowRight');

    expect(view.timeToPx(500)).toBe(25);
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

describe('a Binding for a physical key, named as in KeyboardEvent.code', () => {
  it('matches the key at that place whatever character the layout gives it', () => {
    // The key right of P on a German keyboard.
    const { press } = setup({ bindings: [{ key: 'BracketLeft', command: 'play' }] });

    expect(press('ü', { code: 'BracketLeft' })).toBe(true);
  });

  it('matches with modifier keys that change the character', () => {
    // Option and the key right of P give a quotation mark on a Mac.
    const { press } = setup({ bindings: [{ key: 'Alt+BracketLeft', command: 'play' }] });

    expect(press('“', { code: 'BracketLeft', alt: true })).toBe(true);
  });

  it('does not match a press without a code', () => {
    const { press } = setup({ bindings: [{ key: 'BracketLeft', command: 'play' }] });

    expect(press('[')).toBe(false);
  });
});

describe('a Binding for a character', () => {
  it('matches the physical key of a US keyboard when the layout gives no ASCII character there', () => {
    // Mod and the key of Z on a Russian keyboard.
    const { press } = setup({ bindings: [{ key: 'Mod+z', command: 'play' }] });

    expect(press('я', { code: 'KeyZ', mod: true })).toBe(true);
  });

  it('matches the character and not the place when the layout gives an ASCII character', () => {
    // On a French keyboard the key at the place of Z on a US keyboard gives w.
    const { press } = setup({ bindings: [{ key: 'Mod+z', command: 'play' }] });

    expect([press('w', { code: 'KeyZ', mod: true }), press('z', { code: 'KeyW', mod: true })]).toEqual([false, true]);
  });

  it('matches the physical key of a US keyboard when the modifier keys change the character', () => {
    const { press } = setup({ bindings: [{ key: 'Alt+[', command: 'play' }] });

    expect(press('“', { code: 'BracketLeft', alt: true })).toBe(true);
  });

  it('matches the physical key of a US keyboard for a dead key', () => {
    const { press } = setup({ bindings: [{ key: '[', command: 'play' }] });

    expect(press('Dead', { code: 'BracketLeft' })).toBe(true);
  });
});

describe('a Binding for a symbol', () => {
  it('matches with Shift, which some layouts need for it, without naming Shift', () => {
    const { press } = setup({ bindings: [{ key: '?', command: 'play' }] });

    expect([press('?', { shift: true }), press('?')]).toEqual([true, true]);
  });

  it('matches a symbol outside ASCII too, such as the pound sign that Shift and 3 give on a UK keyboard', () => {
    const { press } = setup({ bindings: [{ key: '\u00a3', command: 'play' }] });

    expect(press('\u00a3', { shift: true })).toBe(true);
  });

  it('needs Shift when it names Shift', () => {
    const { press } = setup({ bindings: [{ key: 'Shift+?', command: 'play' }] });

    expect([press('?', { shift: true }), press('?')]).toEqual([true, false]);
  });

  it('still needs the other modifier keys it names', () => {
    const { press } = setup({ bindings: [{ key: 'Mod+?', command: 'play' }] });

    expect(press('?', { shift: true })).toBe(false);
  });
});

describe('a Binding with a mode in when', () => {
  const app = { razor: false };
  const razorOn: KeyMode = { active: () => app.razor };

  it('applies while its mode is active', () => {
    app.razor = true;
    const { press } = setup({ bindings: defaults => [...defaults, { key: 'x', command: 'play', when: razorOn }] });

    expect(press('x')).toBe(true);
  });

  it('does not apply while its mode is not active', () => {
    app.razor = false;
    const { press } = setup({ bindings: defaults => [...defaults, { key: 'x', command: 'play', when: razorOn }] });

    expect(press('x')).toBe(false);
  });

  it('leaves the Bindings without a mode in effect while a mode that is not exclusive is active', () => {
    app.razor = true;
    const { timeline, press } = setup({
      bindings: defaults => [...defaults, { key: 'x', command: 'play', when: razorOn }],
    });
    timeline.commands.focus({ id: 'a' });

    press('ArrowRight');

    expect(timeline.state.focus.get()?.id).toBe('b');
  });

  it('gets the Timeline and the View of the key', () => {
    const active = vi.fn((_context: KeyModeContext) => true);
    const { timeline, view, press } = setup({
      bindings: defaults => [...defaults, { key: 'x', command: 'play', when: { active } }],
    });

    press('x');

    expect(active.mock.calls[0]?.[0]).toEqual({ timeline, view });
  });
});

describe('an exclusive mode', () => {
  const app = { stepping: true };
  const stepping: KeyMode = { active: () => app.stepping, exclusive: true };
  const stepBinding: Binding<PlaybackCommands> = { key: 's', command: 'play', when: stepping };

  it('keeps every Binding without its mode from applying while it is active', () => {
    app.stepping = true;
    const { timeline, press } = setup({ bindings: defaults => [...defaults, stepBinding] });
    timeline.commands.focus({ id: 'a' });

    press('ArrowRight');

    expect(timeline.state.focus.get()?.id).toBe('a');
  });

  it('leaves a key that it does not bind to the page', () => {
    app.stepping = true;
    const { press } = setup({ bindings: defaults => [...defaults, stepBinding] });

    expect(press('ArrowRight')).toBe(false);
  });

  it('runs its own Bindings', () => {
    app.stepping = true;
    const { press } = setup({ bindings: defaults => [...defaults, stepBinding] });

    expect(press('s')).toBe(true);
  });

  it('keeps the other Bindings while it is not active', () => {
    app.stepping = false;
    const { timeline, press } = setup({ bindings: defaults => [...defaults, stepBinding] });
    timeline.commands.focus({ id: 'a' });

    press('ArrowRight');

    expect([timeline.state.focus.get()?.id, press('s')]).toEqual(['b', false]);
  });

  it('wins over another active exclusive mode when its Binding comes later in the list', () => {
    app.stepping = true;
    const other: KeyMode = { active: () => true, exclusive: true };
    const { press } = setup({
      bindings: defaults => [...defaults, { key: 'o', command: 'play', when: other }, stepBinding],
    });

    expect([press('s'), press('o')]).toEqual([true, false]);
  });
});

describe('the modes of the Bindings', () => {
  it('keep the keys for an exclusive mode whose Bindings run Commands that no Plugin has', () => {
    const tool: KeyMode = { active: () => true, exclusive: true };
    // Without the playback Plugin, so no Plugin has the play Command.
    const { timeline, press } = setup({
      plugins: editorPreset({ playback: false }),
      bindings: defaults => [...defaults, { key: 'z', command: 'play', when: tool }],
    });
    timeline.commands.focus({ id: 'a' });

    press('ArrowRight');

    expect(timeline.state.focus.get()?.id).toBe('a');
  });

  it('ask a mode that is not exclusive only for a key that one of its Bindings has', () => {
    const active = vi.fn(() => true);
    const { press } = setup({
      bindings: defaults => [...defaults, { key: 'x', command: 'play', when: { active } }],
    });

    press('ArrowRight');

    expect(active).not.toHaveBeenCalled();
  });
});
