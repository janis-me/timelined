import '@timelined/dom/base.css';
import { createTimeline, createView, type Viewport } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';

const MAIN = { button: 0, buttons: 1 };

/** `x` is in px from the left edge of the element. Without `init`, the main button is down. */
function pointer(type: string, element: HTMLElement, x: number, init: PointerEventInit = MAIN): void {
  const box = element.getBoundingClientRect();
  element.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: 'mouse',
      clientX: box.left + x,
      clientY: box.top + 2,
      ...init,
    }),
  );
}

/**
 * The lanes are 400 px wide at 0.1 px per ms, so the View shows 4000 ms. `a` is from 0 to 1000 and `b` from 2000 to
 * 3000, and the Navigator is 200 px wide.
 */
function withNavigator() {
  const fixture = mountRegistered();
  fixture.view.setWidth(400);
  const navigator = document.createElement('div');
  navigator.dataset.timelined = 'navigator';
  navigator.style.cssText = 'width: 200px; height: 10px';
  const thumb = document.createElement('div');
  thumb.dataset.timelined = 'navigator-thumb';
  navigator.append(thumb);
  fixture.root.append(navigator);
  const unregister = fixture.dom.navigator(navigator, thumb);
  const startOf = () => fixture.view.state.viewport.get().start;
  return { ...fixture, navigator, thumb, unregister, startOf };
}

describe('the thumb of the Navigator', () => {
  it('covers the part of the extent that the View shows', () => {
    const { view, thumb } = withNavigator();

    // From 1000 the View shows 1000 to 5000 of the extent 0 to 5000.
    view.panBy(100);

    expect([thumb.style.width, thumb.style.transform]).toEqual(['80%', 'translateX(25%)']);
  });

  it('is on the Navigator at its place, as high as the Navigator, with base.css', () => {
    const { view, navigator, thumb } = withNavigator();
    view.panBy(100);

    const bar = navigator.getBoundingClientRect();
    const box = thumb.getBoundingClientRect();
    expect([box.left - bar.left, box.width, box.height]).toEqual([40, 160, 10]);
  });
});

describe('a drag of the thumb', () => {
  it('pans the View by the part of the extent that the pointer moved', () => {
    const { view, thumb, startOf } = withNavigator();
    view.panBy(100);

    // 20 px of 200 are a tenth of the extent of 5000.
    pointer('pointerdown', thumb, 10);
    pointer('pointermove', thumb, 30);

    expect(startOf()).toBe(1500);
  });

  it('stops panning when the pointer is released', () => {
    const { view, thumb, startOf } = withNavigator();
    view.panBy(100);
    pointer('pointerdown', thumb, 10);
    pointer('pointerup', thumb, 10, { button: 0, buttons: 0 });

    pointer('pointermove', thumb, 60, { buttons: 0 });

    expect(startOf()).toBe(1000);
  });
});

describe('a press on the Navigator beside the thumb', () => {
  it('centers the View on the time there', () => {
    const { view, navigator, startOf } = withNavigator();
    view.panBy(100);

    // 20 px of 200 is the time 500 of the extent 0 to 5000, which puts the start at 500 - 2000, and the bounds at 0.
    pointer('pointerdown', navigator, 20);
    const nearStart = startOf();
    view.setVisibleRange(0, 1000);
    pointer('pointerup', navigator, 20, { button: 0, buttons: 0 });
    // Now the extent is 0 to 3000 and the View shows 1000 ms: 180 px is the time 2700.
    pointer('pointerdown', navigator, 180);

    expect([nearStart, startOf()]).toEqual([0, 2200]);
  });
});

describe('the cleanup of the Navigator', () => {
  it('leaves the thumb as it is, and a drag on it no longer pans', () => {
    const { thumb, unregister, startOf } = withNavigator();
    unregister();

    pointer('pointerdown', thumb, 10);
    pointer('pointermove', thumb, 30);

    expect(startOf()).toBe(0);
  });
});

/** A track of 200 px with its thumb, for a View of `view` registered with `dom`. */
function navigatorElements() {
  const navigator = document.createElement('div');
  navigator.dataset.timelined = 'navigator';
  navigator.style.cssText = 'width: 200px; height: 10px';
  const thumb = document.createElement('div');
  thumb.dataset.timelined = 'navigator-thumb';
  navigator.append(thumb);
  return { navigator, thumb };
}

describe('a Navigator of a controlled Viewport', () => {
  it('drags on from where a press beside the thumb centered the View, before the owner passes it back', () => {
    const reported: Viewport[] = [];
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 5000 }] });
    // The owner keeps the Viewport at the start, as one that passes a change back only after a render.
    const view = createView(timeline, {
      viewport: { start: 0, zoom: 0.1 },
      onViewportChange: next => reported.push(next),
    });
    view.setWidth(400);
    const dom = createViewDom(view);
    const root = document.createElement('div');
    const { navigator } = navigatorElements();
    root.append(navigator);
    document.body.replaceChildren(root);
    onTestFinished(dom.root(root));
    dom.navigator(navigator, navigator.firstElementChild as HTMLElement);

    // 120 px of 200 is the time 3000, which centers the 4000 ms of the View at a start of 1000. 20 px are 500 more.
    pointer('pointerdown', navigator, 120);
    pointer('pointermove', navigator, 140);

    expect(reported.map(next => next.start)).toEqual([1000, 1500]);
  });
});

describe('a Navigator and the root', () => {
  it('takes no input before the root registers, and none after its cleanup', () => {
    const fixture = mount();
    fixture.view.setWidth(400);
    const { navigator, thumb } = navigatorElements();
    fixture.root.append(navigator);
    fixture.dom.navigator(navigator, thumb);
    const startOf = () => fixture.view.state.viewport.get().start;

    pointer('pointerdown', navigator, 150);
    pointer('pointerup', navigator, 150, { button: 0, buttons: 0 });
    const before = startOf();
    const stop = fixture.dom.root(fixture.root);
    pointer('pointerdown', navigator, 150);
    pointer('pointerup', navigator, 150, { button: 0, buttons: 0 });
    const withRoot = startOf();
    stop();
    fixture.view.setVisibleRange(0, 4000);
    pointer('pointerdown', navigator, 150);

    expect([before, withRoot > 0, startOf()]).toEqual([0, true, 0]);
  });
});

describe('the keys of the Navigator', () => {
  /** The Navigator with the View at 1000, so it shows 1000 to 5000 of the extent 0 to 5000. */
  function focused() {
    const fixture = withNavigator();
    fixture.view.panBy(100);
    fixture.timeline.transact(tx => tx.updateItem('b', { duration: 8000 }));
    // Now the extent is 0 to 10000.
    return fixture;
  }
  const key = (element: HTMLElement, name: string): void => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  };

  it('pan by a tenth of what the View shows with the arrow keys, and by all of it with Page Up and Page Down', () => {
    const { navigator, startOf } = focused();

    key(navigator, 'ArrowRight');
    const right = startOf();
    key(navigator, 'PageDown');
    const page = startOf();
    key(navigator, 'ArrowLeft');

    expect([right, page, startOf()]).toEqual([1400, 5400, 5000]);
  });

  it('go to the start and the end of the extent with Home and End', () => {
    const { navigator, startOf } = focused();

    key(navigator, 'End');
    const end = startOf();
    key(navigator, 'Home');

    expect([end, startOf()]).toEqual([6000, 0]);
  });
});

describe('the value of the Navigator', () => {
  it('is how far the View is through the extent, in percent, as aria-valuenow', () => {
    const { view, navigator } = withNavigator();

    // From 1000 of the extent 0 to 5000 the View can still go 0: it is at the end.
    view.panBy(100);

    expect(navigator.getAttribute('aria-valuenow')).toBe('100');
  });
});

/** Dispatches a keydown event on the element and returns whether it reached the document, for the Bindings. */
function reachesPage(element: HTMLElement, key: string, init: KeyboardEventInit = {}): boolean {
  let reached = false;
  const onKey = (): void => {
    reached = true;
  };
  document.addEventListener('keydown', onKey);
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  document.removeEventListener('keydown', onKey);
  return reached;
}

describe('a drag of the thumb and another pointer', () => {
  it('goes on after the release of the other pointer', () => {
    const { view, thumb, startOf } = withNavigator();
    view.panBy(100);
    pointer('pointerdown', thumb, 10);

    pointer('pointerup', thumb, 10, { button: 0, buttons: 0, pointerId: 2 });
    pointer('pointermove', thumb, 30);

    expect(startOf()).toBe(1500);
  });

  it('does not center the View on a press of the other pointer beside the thumb', () => {
    const { view, thumb, navigator, startOf } = withNavigator();
    view.panBy(100);
    pointer('pointerdown', thumb, 10);

    pointer('pointerdown', navigator, 20, { ...MAIN, pointerId: 2 });

    expect(startOf()).toBe(1000);
  });
});

describe('a press on the Navigator with another button than the main one', () => {
  it('does not center the View', () => {
    const { view, navigator, startOf } = withNavigator();
    view.panBy(100);

    pointer('pointerdown', navigator, 20, { button: 2, buttons: 2 });

    expect(startOf()).toBe(1000);
  });
});

describe('a drag of the thumb whose release no event reported, as outside the page', () => {
  it('ends at the next move without the main button, and a later move pans nothing', () => {
    const { view, thumb, startOf } = withNavigator();
    view.panBy(100);
    pointer('pointerdown', thumb, 10);

    pointer('pointermove', thumb, 30, { button: -1, buttons: 0 });
    pointer('pointermove', thumb, 60);

    expect(startOf()).toBe(1000);
  });
});

describe('the cleanup of the Navigator during a drag of the thumb', () => {
  it('releases the pointer from the Navigator', () => {
    const { view, navigator, thumb, unregister } = withNavigator();
    view.panBy(100);
    pointer('pointerdown', thumb, 10);
    vi.spyOn(navigator, 'hasPointerCapture').mockReturnValue(true);
    const release = vi.spyOn(navigator, 'releasePointerCapture');

    unregister();

    expect(release).toHaveBeenCalledExactlyOnceWith(1);
  });
});

describe('a Navigator before the width of the View is known', () => {
  /** The Navigator of a View whose lanes reported no width yet, so it has no extent. */
  function unmeasured() {
    const fixture = mountRegistered();
    const { navigator, thumb } = navigatorElements();
    fixture.root.append(navigator);
    fixture.dom.navigator(navigator, thumb);
    return { ...fixture, navigator, thumb };
  }

  it('has its thumb marked as hidden', () => {
    const { thumb } = unmeasured();

    expect(thumb.getAttribute('data-hidden')).toBe('');
  });

  it('leaves a key to the Bindings of the Timeline', () => {
    const { navigator } = unmeasured();

    expect(reachesPage(navigator, 'End')).toBe(true);
  });

  it('does not center the View on a press', () => {
    const { view, navigator } = unmeasured();

    pointer('pointerdown', navigator, 150);

    expect(view.state.viewport.get().start).toBe(0);
  });
});

describe('a key on the Navigator that is not one of its keys', () => {
  it('pans nothing and goes on to the Bindings of the Timeline', () => {
    const { view, navigator, startOf } = withNavigator();
    view.panBy(100);

    const reached = reachesPage(navigator, 'x');

    expect([startOf(), reached]).toEqual([1000, true]);
  });
});

describe('an arrow key on the Navigator with a modifier key held', () => {
  it.for([
    ['Ctrl', { ctrlKey: true }],
    ['Alt', { altKey: true }],
    ['Meta', { metaKey: true }],
  ] as const)('pans nothing with %s and goes on to the Bindings of the Timeline', ([, init]) => {
    const { timeline, view, navigator, startOf } = withNavigator();
    view.panBy(100);
    // Without Bindings, which could pan the View for the key, as Mod+ArrowLeft does.
    timeline.setOptions({ bindings: [] });

    const reached = reachesPage(navigator, 'ArrowLeft', init);

    expect([startOf(), reached]).toEqual([1000, true]);
  });
});
