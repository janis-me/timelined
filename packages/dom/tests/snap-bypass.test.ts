import { describe, expect, it } from 'vitest';
import { mountRegistered } from './fixtures/mount';

const MAIN = { button: 0, buttons: 1 };
/** Both keys, so Mod is held on every platform. */
const MOD = { metaKey: true, ctrlKey: true };

/** `x` is in px from the left edge of the element. */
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

/**
 * At 0.1 px per ms, `a` is from 0 to 100 px and `b` from 200 to 300 px. A drag of `a` by 95 px brings its end 5 px
 * before the start of `b`, so it snaps there.
 */
function dragAToNearB(init: PointerEventInit = MAIN) {
  const fixture = mountRegistered();
  pointer('pointerdown', fixture.a, 10);
  pointer('pointermove', fixture.lane, 105, init);
  return fixture;
}

describe('a drag with the Mod key held', () => {
  it('does not snap', async () => {
    const { a } = dragAToNearB({ ...MAIN, ...MOD });
    await nextFrame();

    expect(a.style.transform).toBe('translateX(95px)');
  });

  it('snaps without it', async () => {
    const { a } = dragAToNearB();
    await nextFrame();

    expect(a.style.transform).toBe('translateX(100px)');
  });
});

describe('a press of the Mod key during a drag', () => {
  it('stops the snapping without a move of the pointer', async () => {
    const { a } = dragAToNearB();
    await nextFrame();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Meta', ...MOD }));
    await nextFrame();

    expect(a.style.transform).toBe('translateX(95px)');
  });

  it('snaps again when the key is released', async () => {
    const { a } = dragAToNearB({ ...MAIN, ...MOD });
    await nextFrame();

    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Meta' }));
    await nextFrame();

    expect(a.style.transform).toBe('translateX(100px)');
  });
});
