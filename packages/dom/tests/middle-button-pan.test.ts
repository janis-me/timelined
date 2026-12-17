import { describe, expect, it, vi } from 'vitest';
import { mountRegistered } from './fixtures/mount';

const MIDDLE = { button: 1, buttons: 4 };

/** `x` is in px from the left edge of the element. Without `init`, the middle button is down. */
function pointer(type: string, element: HTMLElement, x: number, init: PointerEventInit = MIDDLE): PointerEvent {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    pointerType: 'mouse',
    clientX: element.getBoundingClientRect().left + x,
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

describe('a drag with the middle button that starts in a lane', () => {
  it('pans against the direction of the drag, so the content follows the pointer', async () => {
    const { lane, content } = mountRegistered();

    pointer('pointerdown', lane, 100);
    pointer('pointermove', lane, 60);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-40px)');
  });

  it('pans by the sum of the moves of one frame', async () => {
    const { lane, content } = mountRegistered();

    pointer('pointerdown', lane, 100);
    pointer('pointermove', lane, 90);
    pointer('pointermove', lane, 60);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-40px)');
  });

  it('captures the pointer, so the moves reach the root when the pointer leaves it', () => {
    const { root, lane } = mountRegistered();
    const capture = vi.spyOn(root, 'setPointerCapture');

    pointer('pointerdown', lane, 100);

    expect(capture).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('ends when the button is released', async () => {
    const { lane, content } = mountRegistered();

    pointer('pointerdown', lane, 100);
    pointer('pointerup', lane, 100, { button: 1, buttons: 0 });
    pointer('pointermove', lane, 60);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('ends when the browser cancels the pointer', async () => {
    const { lane, content } = mountRegistered();

    pointer('pointerdown', lane, 100);
    pointer('pointercancel', lane, 100, { buttons: 0 });
    pointer('pointermove', lane, 60);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('ends when the root loses the capture of the pointer', async () => {
    const { root, lane, content } = mountRegistered();

    pointer('pointerdown', lane, 100);
    // The event of the element that had the capture, which is the root.
    pointer('lostpointercapture', root, 100);
    pointer('pointermove', lane, 60);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('ends with a move that has the middle button up, when the release was missed', async () => {
    const { lane, content } = mountRegistered();

    pointer('pointerdown', lane, 100);
    pointer('pointermove', lane, 60, { buttons: 0 });
    pointer('pointermove', lane, 20);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('ignores the moves of another pointer', async () => {
    const { lane, content } = mountRegistered();

    pointer('pointerdown', lane, 100);
    pointer('pointermove', lane, 60, { pointerId: 2, pointerType: 'touch', buttons: 1 });
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('cancels the press, so the browser does not start its own scrolling', () => {
    const { lane } = mountRegistered();

    expect(pointer('pointerdown', lane, 100).defaultPrevented).toBe(true);
  });
});

describe('a drag with the primary button in a lane', () => {
  it('does not pan', async () => {
    const { lane, content } = mountRegistered();

    pointer('pointerdown', lane, 100, { button: 0, buttons: 1 });
    pointer('pointermove', lane, 60, { buttons: 1 });
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });
});

describe('a drag with the middle button that starts outside every lane', () => {
  it('does not pan', async () => {
    const { button, content } = mountRegistered();

    pointer('pointerdown', button, 10);
    pointer('pointermove', button, 0);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });
});

describe('a press of the middle button on a control of the app inside a lane', () => {
  it('is left to the control', () => {
    const { lane } = mountRegistered();
    const input = document.createElement('input');
    lane.append(input);

    expect(pointer('pointerdown', input, 5).defaultPrevented).toBe(false);
  });
});

describe('a move without the middle button during a drag with it', () => {
  it('releases the pointer: the button went up while another one was held, so no release was sent', () => {
    const { root, lane } = mountRegistered();
    // The pointer of a test is not a real one, so the root never has its capture.
    vi.spyOn(root, 'hasPointerCapture').mockReturnValue(true);
    const release = vi.spyOn(root, 'releasePointerCapture');
    pointer('pointerdown', lane, 100);

    pointer('pointermove', lane, 60, { buttons: 1 });

    expect(release).toHaveBeenCalledExactlyOnceWith(1);
  });
});

describe('the cleanup of the root during a drag with the middle button', () => {
  it('releases the pointer', () => {
    const { dom, root, lane } = mountRegistered();
    const stop = dom.root(root);
    // The pointer of a test is not a real one, so the root never has its capture.
    vi.spyOn(root, 'hasPointerCapture').mockReturnValue(true);
    const release = vi.spyOn(root, 'releasePointerCapture');
    pointer('pointerdown', lane, 100);

    stop();

    expect(release).toHaveBeenCalledExactlyOnceWith(1);
  });
});
