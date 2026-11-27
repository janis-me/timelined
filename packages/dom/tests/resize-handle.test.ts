import { describe, expect, it } from 'vitest';
import { mountRegistered } from './fixtures/mount';

const MAIN = { button: 0, buttons: 1 };
const RELEASED = { button: 0, buttons: 0 };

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
      clientY: box.top + 5,
      ...init,
    }),
  );
}

function nextFrame(): Promise<void> {
  return new Promise(resolve => {
    requestAnimationFrame(() => resolve());
  });
}

/** The Item `a` is at 0 px and 100 px wide, at 0.1 px per ms, with an 8 px handle inside it at one edge. */
function mountWithHandle(edge: 'start' | 'end') {
  const fixture = mountRegistered();
  const handle = document.createElement('div');
  handle.style.cssText = `position: absolute; top: 0; ${edge === 'end' ? 'right' : 'left'}: 0; width: 8px; height: 20px`;
  fixture.a.append(handle);
  const unregister = fixture.dom.resizeHandle(edge, handle);
  return { ...fixture, handle, unregister };
}

describe('a drag on the handle at the end of an Item', () => {
  it('makes the Item wider with the pointer', async () => {
    const { lane, a, handle } = mountWithHandle('end');

    pointer('pointerdown', handle, 4);
    pointer('pointermove', lane, 146);
    await nextFrame();

    expect([a.style.transform, a.style.width]).toEqual(['translateX(0px)', '150px']);
  });

  it('changes the duration when the button is released', () => {
    const { timeline, lane, handle } = mountWithHandle('end');
    pointer('pointerdown', handle, 4);
    pointer('pointermove', lane, 146);

    pointer('pointerup', lane, 146, RELEASED);

    expect(timeline.getItem('a')).toEqual({ id: 'a', start: 0, duration: 1500 });
  });
});

describe('a drag on the handle at the start of an Item', () => {
  it('moves the start and keeps the end where it is', () => {
    const { timeline, lane, handle } = mountWithHandle('start');
    pointer('pointerdown', handle, 4);
    pointer('pointermove', lane, 24);

    pointer('pointerup', lane, 24, RELEASED);

    expect(timeline.getItem('a')).toEqual({ id: 'a', start: 200, duration: 800 });
  });
});

describe('a handle after its cleanup', () => {
  it('is part of its Item: a drag on it moves the Item', () => {
    const { timeline, lane, handle, unregister } = mountWithHandle('end');
    unregister();
    pointer('pointerdown', handle, 4);
    pointer('pointermove', lane, 146);

    pointer('pointerup', lane, 146, RELEASED);

    expect(timeline.getItem('a')).toEqual({ id: 'a', start: 500, duration: 1000 });
  });
});

describe('a handle outside every Item', () => {
  it('is the empty part of the lane: a drag on it starts nothing', () => {
    const { timeline, lane, dom } = mountRegistered();
    const handle = document.createElement('div');
    handle.style.cssText = 'position: absolute; top: 50px; left: 300px; width: 8px; height: 20px';
    lane.append(handle);
    dom.resizeHandle('end', handle);
    pointer('pointerdown', handle, 4);
    pointer('pointermove', lane, 360);

    pointer('pointerup', lane, 360, RELEASED);

    expect(timeline.state.selection.get().ids).toEqual([]);
  });
});

describe('the drag and drop of the browser', () => {
  it('does not start from an image inside a handle, so the handle can be dragged', () => {
    const { handle } = mountWithHandle('end');
    const image = document.createElement('img');
    handle.append(image);
    const event = new DragEvent('dragstart', { bubbles: true, cancelable: true });

    image.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });
});
