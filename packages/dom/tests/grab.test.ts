import { afterEach, describe, expect, it } from 'vitest';
import { mountRegistered } from './fixtures/mount';

function keydown(element: HTMLElement, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  element.dispatchEvent(event);
  return event;
}

/** `a` has the focus of the browser and is grabbed with Alt+Enter. */
function grabA() {
  const fixture = mountRegistered();
  fixture.a.focus();
  keydown(fixture.a, 'Enter', { altKey: true });
  return fixture;
}

afterEach(() => {
  // Removes the visibility of the page that a test set.
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('a grab', () => {
  it('starts with Alt+Enter on an Item element', () => {
    const { timeline } = grabA();

    expect(timeline.state.grab.get()).toEqual({ part: 'item' });
  });

  it('is cancelled by Tab, which still moves the focus of the browser on', () => {
    const { timeline, a } = grabA();

    const event = keydown(a, 'Tab');

    expect([timeline.state.grab.get(), event.defaultPrevented]).toEqual([null, false]);
  });

  it('is cancelled when the window loses the focus', () => {
    const { timeline } = grabA();

    window.dispatchEvent(new Event('blur'));

    expect(timeline.state.grab.get()).toBeNull();
  });

  it('is cancelled when the page is hidden', () => {
    const { timeline } = grabA();

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));

    expect(timeline.state.grab.get()).toBeNull();
  });

  it('is cancelled by a press of a pointer anywhere', () => {
    const { timeline } = grabA();

    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    expect(timeline.state.grab.get()).toBeNull();
  });

  it('changes nothing it was cancelled for', () => {
    const { timeline, a } = grabA();
    keydown(a, 'ArrowRight');

    keydown(a, 'Tab');

    expect(timeline.getItem('a')?.start).toBe(0);
  });
});

describe('a Gesture of a drag', () => {
  it('is not cancelled by Tab, which only ends a grab', () => {
    const { timeline, a } = mountRegistered();
    a.focus();
    timeline.commands.select({ ids: ['a'] });
    timeline.setGesture({ kind: 'move', delta: 10, trackDelta: 0 });

    keydown(a, 'Tab');

    expect(timeline.state.gesture.get()?.delta).toBe(10);
  });
});
