import { describe, expect, it, vi } from 'vitest';
import { mountRegistered } from './fixtures/mount';

/** Dispatches a wheel event at 100 px from the left edge of the element and returns it. */
function wheel(element: HTMLElement, init: WheelEventInit): WheelEvent {
  const event = new WheelEvent('wheel', {
    bubbles: true,
    cancelable: true,
    clientX: element.getBoundingClientRect().left + 100,
    ...init,
  });
  element.dispatchEvent(event);
  return event;
}

function nextFrame(): Promise<void> {
  return new Promise(resolve => {
    requestAnimationFrame(() => resolve());
  });
}

// Item b starts at 2000 and lasts 1000. At 0.1 px per time unit it is at 200 px and 100 px wide.
describe('a horizontal wheel over a lane', () => {
  it('pans by its px in the next frame', async () => {
    const { lane, content } = mountRegistered();

    wheel(lane, { deltaX: 50 });
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-50px)');
  });

  it('is cancelled, so the browser does not go back or forward in the history', () => {
    const { lane } = mountRegistered();

    expect(wheel(lane, { deltaX: 50 }).defaultPrevented).toBe(true);
  });

  it('pans by 16 px per line when it is measured in lines', async () => {
    const { lane, content } = mountRegistered();

    wheel(lane, { deltaX: 2, deltaMode: WheelEvent.DOM_DELTA_LINE });
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-32px)');
  });

  it('pans when it is over an Item element', async () => {
    const { a, content } = mountRegistered();

    wheel(a, { deltaX: 50 });
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-50px)');
  });
});

describe('several wheel events in one frame', () => {
  it('change the Viewport once, by their sum', async () => {
    const { view, lane, content } = mountRegistered();
    const listener = vi.fn();
    view.state.viewport.subscribe(listener);

    wheel(lane, { deltaX: 20 });
    wheel(lane, { deltaX: 30 });
    await nextFrame();

    expect(listener).toHaveBeenCalledOnce();
    expect(content.style.transform).toBe('translateX(-50px)');
  });
});

describe('a vertical wheel over a lane', () => {
  it('is left to the browser', async () => {
    const { lane, content } = mountRegistered();

    const event = wheel(lane, { deltaY: 50 });
    await nextFrame();

    expect(event.defaultPrevented).toBe(false);
    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('pans by its px when Shift is held', async () => {
    const { lane, content } = mountRegistered();

    wheel(lane, { deltaY: 50, shiftKey: true });
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-50px)');
  });
});

describe('a wheel with Ctrl over a lane, as a pinch on a trackpad sends it', () => {
  it('zooms around the pointer in the next frame', async () => {
    // The time 1000 is under the pointer at 100 px. At twice the zoom it stays there with a start of 500.
    const { lane, b } = mountRegistered();

    wheel(lane, { deltaY: -100, ctrlKey: true });
    await nextFrame();

    expect(b.style.transform).toBe('translateX(300px)');
    expect(b.style.width).toBe('200px');
  });

  it('zooms around the pointer after a pan', async () => {
    // After the pan the Viewport starts at 500, so the time 1500 is under the pointer and stays there:
    // the Viewport then starts at 1000, and Item b is 200 px after it.
    const { view, lane, b } = mountRegistered();
    view.panBy(50);

    wheel(lane, { deltaY: -100, ctrlKey: true });
    await nextFrame();

    expect(b.style.transform).toBe('translateX(200px)');
  });

  it('is cancelled, so the browser does not zoom the page', () => {
    const { lane } = mountRegistered();

    expect(wheel(lane, { deltaY: -100, ctrlKey: true }).defaultPrevented).toBe(true);
  });
});

describe('several wheels with Ctrl in one frame', () => {
  it('zoom once, by the sum of their deltas', async () => {
    const { view, lane, b } = mountRegistered();
    const listener = vi.fn();
    view.state.viewport.subscribe(listener);

    wheel(lane, { deltaY: -40, ctrlKey: true });
    wheel(lane, { deltaY: -60, ctrlKey: true });
    await nextFrame();

    expect(listener).toHaveBeenCalledOnce();
    expect(b.style.width).toBe('200px');
  });
});

describe('a wheel with Ctrl that is only horizontal', () => {
  it('pans', async () => {
    const { lane, b, content } = mountRegistered();

    wheel(lane, { deltaX: 50, ctrlKey: true });
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-50px)');
    expect(b.style.width).toBe('100px');
  });
});

describe('a wheel with the Meta key over a lane', () => {
  it('zooms', async () => {
    const { lane, b } = mountRegistered();

    wheel(lane, { deltaY: -100, metaKey: true });
    await nextFrame();

    expect(b.style.width).toBe('200px');
  });
});

describe('a horizontal wheel outside every registered lane', () => {
  it('is left to the browser', async () => {
    const { button, content } = mountRegistered();

    const event = wheel(button, { deltaX: 50 });
    await nextFrame();

    expect(event.defaultPrevented).toBe(false);
    expect(content.style.transform).toBe('translateX(0px)');
  });
});

describe('a wheel with Ctrl outside every registered lane', () => {
  it('is left to the browser', () => {
    const { button } = mountRegistered();

    expect(wheel(button, { deltaY: -100, ctrlKey: true }).defaultPrevented).toBe(false);
  });
});

describe('the cleanup of the root', () => {
  it('leaves a later wheel to the browser', () => {
    const { dom, root, lane } = mountRegistered();
    const stop = dom.root(root);

    stop();

    expect(wheel(lane, { deltaX: 50 }).defaultPrevented).toBe(false);
  });

  it('drops a wheel that waits for the next frame', async () => {
    const { dom, root, lane, content } = mountRegistered();
    const stop = dom.root(root);

    wheel(lane, { deltaX: 50 });
    stop();
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });
});
