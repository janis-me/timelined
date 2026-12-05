import { createTimeline, createView } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { grabMode } from '@timelined/plugins';
import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { mountRegistered } from './fixtures/mount';
import { showChange } from './fixtures/preview';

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
    const { timeline, view } = grabA();

    expect(grabMode.active({ timeline, view })).toBe(true);
  });

  it('is cancelled by Tab, which still moves the focus of the browser on', () => {
    const { timeline, view, a } = grabA();

    const event = keydown(a, 'Tab');

    expect([grabMode.active({ timeline, view }), event.defaultPrevented]).toEqual([false, false]);
  });

  it('is cancelled when the window loses the focus', () => {
    const { timeline, view } = grabA();

    window.dispatchEvent(new Event('blur'));

    expect(grabMode.active({ timeline, view })).toBe(false);
  });

  it('is cancelled when the page is hidden', () => {
    const { timeline, view } = grabA();

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));

    expect(grabMode.active({ timeline, view })).toBe(false);
  });

  it('goes on when the visibility of the page changes and it is still visible', () => {
    const { timeline, view } = grabA();

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));

    expect(grabMode.active({ timeline, view })).toBe(true);
  });

  it('is cancelled by a press of a pointer anywhere', () => {
    const { timeline, view } = grabA();

    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    expect(grabMode.active({ timeline, view })).toBe(false);
  });

  it('changes nothing it was cancelled for', () => {
    const { timeline, a } = grabA();
    keydown(a, 'ArrowRight');

    keydown(a, 'Tab');

    expect(timeline.getItem('a')?.start).toBe(0);
  });
});

describe('a Preview that claims a Key mode', () => {
  it('is ended by Tab also when no grab Plugin made it, as any interaction of the keys', () => {
    const { timeline, a } = mountRegistered();
    a.focus();
    const mode = { active: () => true, exclusive: true };
    timeline.setPreview({ ids: ['a'], write: tx => tx.updateItem('a', { start: 10 }), keyMode: mode });

    keydown(a, 'Tab');

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('is ended by a press in a document without a window, where the root is', () => {
    const page = document.implementation.createHTMLDocument('');
    const root = page.createElement('div');
    page.body.append(root);
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 1000 }] });
    const dom = createViewDom(createView(timeline));
    onTestFinished(dom.root(root));
    const mode = { active: () => true, exclusive: true };
    timeline.setPreview({ ids: ['a'], write: tx => tx.updateItem('a', { start: 10 }), keyMode: mode });

    page.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    expect(timeline.state.preview.get()).toBeNull();
  });
});

describe('a Preview without a Key mode', () => {
  it('is not ended by Tab, which ends only an interaction of the keys', () => {
    const { timeline, a } = mountRegistered();
    a.focus();
    timeline.commands.select({ ids: ['a'] });
    showChange(timeline, { kind: 'move', delta: 10, trackDelta: 0 });

    keydown(a, 'Tab');

    expect(timeline.state.preview.get()?.items.get('a')?.start).toBe(10);
  });
});
