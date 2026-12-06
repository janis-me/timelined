import { describe, expect, it } from 'vitest';
import { mountRegistered } from './fixtures/mount';
import { onPlatform } from './fixtures/platform';

/** Dispatches a keydown event on the element and returns it. */
function keydown(element: HTMLElement, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  element.dispatchEvent(event);
  return event;
}

describe('a key with a Binding, pressed on an Item element', () => {
  it('runs the Command of the Binding', () => {
    const { timeline, a } = mountRegistered();
    a.focus();

    keydown(a, 'ArrowRight');

    expect(timeline.state.focus.get()?.id).toBe('b');
  });

  it('moves the focus of the browser with the Focus', () => {
    const { a, b } = mountRegistered();
    a.focus();

    keydown(a, 'ArrowRight');

    expect(document.activeElement).toBe(b);
  });

  it('is cancelled, so the browser does not scroll the page', () => {
    const { a } = mountRegistered();
    a.focus();

    expect(keydown(a, 'ArrowRight').defaultPrevented).toBe(true);
  });

  it('counts the Command key on an Apple device, and the Ctrl key elsewhere, as Mod', () => {
    const { timeline, a } = mountRegistered();
    a.focus();
    timeline.commands.select({ ids: ['a'] });

    keydown(a, 'ArrowRight', /Mac|iPhone|iPad/.test(navigator.platform) ? { metaKey: true } : { ctrlKey: true });

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });

  it('is left to the browser when the Command key and the Ctrl key are both held', () => {
    const { a } = mountRegistered();
    a.focus();

    expect(keydown(a, 'ArrowRight', { metaKey: true, ctrlKey: true }).defaultPrevented).toBe(false);
  });

  it('is left to the browser while text is being composed', () => {
    const { a } = mountRegistered();
    a.focus();

    expect(keydown(a, 'ArrowRight', { isComposing: true }).defaultPrevented).toBe(false);
  });
});

describe('a key without a Binding, pressed on an Item element', () => {
  it('is left to the browser', () => {
    const { a } = mountRegistered();
    a.focus();

    expect(keydown(a, 'x').defaultPrevented).toBe(false);
  });
});

describe('a key pressed in a control of the app inside a lane', () => {
  it('is left to the control', () => {
    const { timeline, a } = mountRegistered();
    timeline.commands.focus({ id: 'a' });
    const input = document.createElement('input');
    a.append(input);

    const event = keydown(input, 'ArrowRight');

    expect([event.defaultPrevented, timeline.state.focus.get()?.id]).toEqual([false, 'a']);
  });
});

describe('a key pressed after the cleanup of the root ran', () => {
  it('does nothing', () => {
    const { timeline, dom, root, a } = mountRegistered();
    const stop = dom.root(root);
    a.focus();

    stop();
    keydown(a, 'ArrowRight');

    expect(timeline.state.focus.get()?.id).toBe('a');
  });
});

describe('the place of a key on the keyboard', () => {
  it('reaches the Bindings, so a Binding for a place matches whatever the layout types there', () => {
    const { timeline, a } = mountRegistered();
    timeline.setOptions({ bindings: [{ key: 'BracketLeft', command: 'selectAll' }] });
    a.focus();

    keydown(a, 'ü', { code: 'BracketLeft' });

    expect(timeline.state.selection.get().ids).toEqual(['a', 'b']);
  });
});

describe('a character typed with AltGr', () => {
  it('is Alt on a Mac, where Firefox reports Option as AltGraph', () => {
    onPlatform('MacIntel');
    const { timeline, a } = mountRegistered();
    timeline.setOptions({ bindings: [{ key: 'Alt+ArrowUp', command: 'selectAll' }] });
    a.focus();

    keydown(a, 'ArrowUp', { code: 'ArrowUp', altKey: true, modifierAltGraph: true });

    expect(timeline.state.selection.get().ids).toEqual(['a', 'b']);
  });

  it('matches a Binding without modifier keys, although the browser reports Ctrl and Alt for AltGr', () => {
    onPlatform('Win32');
    const { timeline, a } = mountRegistered();
    timeline.setOptions({ bindings: [{ key: '[', command: 'selectAll' }] });
    a.focus();

    keydown(a, '[', { code: 'Digit8', ctrlKey: true, altKey: true, modifierAltGraph: true });

    expect(timeline.state.selection.get().ids).toEqual(['a', 'b']);
  });
});

describe('a key on a device that is not an Apple one', () => {
  it('counts the Ctrl key as Mod', () => {
    onPlatform('Win32');
    const { timeline, a } = mountRegistered();
    timeline.setOptions({ bindings: [{ key: 'Mod+ArrowUp', command: 'selectAll' }] });
    a.focus();

    keydown(a, 'ArrowUp', { code: 'ArrowUp', ctrlKey: true });

    expect(timeline.state.selection.get().ids).toEqual(['a', 'b']);
  });

  it('is left to the system while the Windows key is held', () => {
    onPlatform('Win32');
    const { timeline, a } = mountRegistered();
    a.focus();

    const event = keydown(a, 'ArrowRight', { metaKey: true });

    expect([event.defaultPrevented, timeline.state.focus.get()?.id]).toEqual([false, 'a']);
  });
});

describe('the keys that browsers use for going back and forward', () => {
  it.for([
    ['Alt', { altKey: true }],
    ['Mod', /Mac|iPhone|iPad/.test(navigator.platform) ? { metaKey: true } : { ctrlKey: true }],
  ] as const)('are cancelled inside the root with %s, also when no Command took them', ([, init]) => {
    const { timeline, a } = mountRegistered();
    timeline.setOptions({ bindings: [] });
    a.focus();

    expect(keydown(a, 'ArrowLeft', init).defaultPrevented).toBe(true);
  });

  it('are left alone outside the root', () => {
    mountRegistered();
    const outside = document.createElement('div');
    document.body.append(outside);

    expect(keydown(outside, 'ArrowLeft', { altKey: true }).defaultPrevented).toBe(false);
  });
});
