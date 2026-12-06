import { describe, expect, it, onTestFinished, vi } from 'vitest';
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
      clientY: box.top + 5,
      ...init,
    }),
  );
}

function frames(count: number): Promise<void> {
  return new Promise(resolve => {
    const next = (left: number): void => {
      if (left === 0) {
        resolve();
      } else {
        requestAnimationFrame(() => next(left - 1));
      }
    };
    next(count);
  });
}

/** The lane is 400 px wide at 0.1 px per ms. A drag of `a`, pressed 10 px into it, that ends `px` from the lane's left edge. */
async function dragATo(px: number) {
  const fixture = mountRegistered();
  // A drag left at an edge would pan on in the tests after it.
  onTestFinished(fixture.unregister);
  pointer('pointerdown', fixture.a, 10);
  pointer('pointermove', fixture.lane, px);
  await frames(1);
  const startOf = () => fixture.view.state.viewport.get().start;
  return { ...fixture, startOf };
}

describe('a drag near an edge of the lanes', () => {
  it('pans the View while the pointer stays near the right edge, and the dragged Item goes along', async () => {
    // Without a pan, the pointer at 395 px puts the start of `a` at 3850.
    const { timeline, startOf } = await dragATo(395);

    await frames(10);

    expect([startOf() > 0, (timeline.state.preview.get()?.items.get('a')?.start ?? 0) > 3850]).toEqual([true, true]);
  });

  it('stops panning when the pointer leaves the edge', async () => {
    const { lane, startOf } = await dragATo(395);
    await frames(3);
    pointer('pointermove', lane, 200);
    await frames(1);
    const stopped = startOf();

    await frames(5);

    expect(startOf()).toBe(stopped);
  });

  it('stops panning when the drag ends', async () => {
    const { lane, startOf } = await dragATo(395);
    await frames(3);
    pointer('pointerup', lane, 395, { button: 0, buttons: 0 });
    const ended = startOf();

    await frames(5);

    expect(startOf()).toBe(ended);
  });

  it('stops panning when the View ends the drag, as on Escape, while the pointer stands still', async () => {
    const { a, startOf } = await dragATo(395);
    await frames(3);
    const cancelled = startOf();

    a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    await frames(5);

    expect(startOf()).toBe(cancelled);
  });

  it('stops asking the View to pan at a pan bound, and starts again when the pointer moves', async () => {
    const { view, lane, startOf } = await dragATo(3);
    await frames(2);
    const pans = vi.spyOn(view, 'input');

    await frames(5);
    const atBound = pans.mock.calls.filter(([input]) => input.type === 'pan').length;
    pointer('pointermove', lane, 395);
    await frames(5);

    expect([atBound, startOf() > 0]).toEqual([0, true]);
  });

  it('pans nothing when the View ends the drag, as on Escape, before the first frame', async () => {
    const fixture = mountRegistered();
    onTestFinished(fixture.unregister);
    pointer('pointerdown', fixture.a, 10);
    pointer('pointermove', fixture.lane, 395);

    fixture.a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await frames(5);

    expect(fixture.view.state.viewport.get().start).toBe(0);
  });

  it('pans once in a frame after several moves near the edge in that frame', async () => {
    const fixture = mountRegistered();
    onTestFinished(fixture.unregister);
    pointer('pointerdown', fixture.a, 10);
    const pans = vi.spyOn(fixture.view, 'input');

    pointer('pointermove', fixture.lane, 395);
    pointer('pointermove', fixture.lane, 398);
    await frames(1);

    expect(pans.mock.calls.filter(([input]) => input.type === 'pan').length).toBe(1);
  });

  it('pans no further than the pan bounds near the left edge', async () => {
    const { startOf } = await dragATo(3);

    await frames(5);

    expect(startOf()).toBe(0);
  });
});
