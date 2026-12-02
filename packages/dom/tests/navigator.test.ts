import '@timelined/dom/base.css';
import { describe, expect, it } from 'vitest';
import { mountRegistered } from './fixtures/mount';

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
