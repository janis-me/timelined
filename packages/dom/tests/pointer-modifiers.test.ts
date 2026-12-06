import type { PointerModifiers } from '@timelined/core';
import { describe, expect, it } from 'vitest';
import { mountRegistered } from './fixtures/mount';
import { onPlatform } from './fixtures/platform';

const MAIN = { button: 0, buttons: 1 };

/** `x` is in px from the left edge of the element. */
function pointer(type: string, element: HTMLElement, x: number, init: PointerEventInit = {}): void {
  const box = element.getBoundingClientRect();
  element.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: 'mouse',
      clientX: box.left + x,
      clientY: box.top + 5,
      ...MAIN,
      ...init,
    }),
  );
}

function nextFrame(): Promise<void> {
  return new Promise(resolve => {
    requestAnimationFrame(() => resolve());
  });
}

const keysOf = ({ shift, alt, mod }: PointerModifiers): PointerModifiers => ({ shift, alt, mod });

/** The fixture with a Plugin whose handler takes every drag and click first, and keeps the modifier keys it got. */
function withSpy() {
  const fixture = mountRegistered();
  const got: { downs: PointerModifiers[]; moves: PointerModifiers[]; clicks: PointerModifiers[] } = {
    downs: [],
    moves: [],
    clicks: [],
  };
  fixture.timeline.use({
    name: 'spy',
    pointerHandlers: [
      {
        drag: down => {
          got.downs.push(keysOf(down));
          return { move: at => void got.moves.push(keysOf(at)), end: () => undefined, cancel: () => undefined };
        },
        click: event => {
          got.clicks.push(keysOf(event));
          return true;
        },
      },
    ],
  });
  return { ...fixture, got };
}

describe('the modifier keys of a pointer', () => {
  it('go with the start of a drag, from the press', async () => {
    const { a, lane, got } = withSpy();

    pointer('pointerdown', a, 10, { shiftKey: true, altKey: true });
    pointer('pointermove', lane, 30);
    await nextFrame();

    expect(got.downs).toEqual([{ shift: true, alt: true, mod: false }]);
  });

  it('go with each move of a drag', async () => {
    const { a, lane, got } = withSpy();
    pointer('pointerdown', a, 10);

    pointer('pointermove', lane, 30, { shiftKey: true });
    await nextFrame();

    expect(got.moves.at(-1)).toEqual({ shift: true, alt: false, mod: false });
  });

  it('go with a move when Alt is pressed while the pointer stands still', async () => {
    const { a, lane, got } = withSpy();
    pointer('pointerdown', a, 10);
    pointer('pointermove', lane, 30);
    await nextFrame();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', altKey: true }));
    await nextFrame();

    expect(got.moves.at(-1)).toEqual({ shift: false, alt: true, mod: false });
  });

  it('go with a click, Alt too', () => {
    const { a, got } = withSpy();

    a.dispatchEvent(new MouseEvent('click', { bubbles: true, altKey: true }));

    expect(got.clicks).toEqual([{ shift: false, alt: true, mod: false }]);
  });
});

describe('Mod of a pointer', () => {
  it.for([
    ['the Command key on an Apple device', 'MacIntel', { metaKey: true }],
    ['the Ctrl key on a device that is not an Apple one', 'Win32', { ctrlKey: true }],
  ] as const)('is %s', ([, platform, init]) => {
    onPlatform(platform);
    const { a, got } = withSpy();

    a.dispatchEvent(new MouseEvent('click', { bubbles: true, ...init }));

    expect(got.clicks).toEqual([{ shift: false, alt: false, mod: true }]);
  });

  it.for([
    ['the Ctrl key on an Apple device', 'MacIntel', { ctrlKey: true }],
    ['the Windows key on a device that is not an Apple one', 'Win32', { metaKey: true }],
  ] as const)('is not %s', ([, platform, init]) => {
    onPlatform(platform);
    const { a, got } = withSpy();

    a.dispatchEvent(new MouseEvent('click', { bubbles: true, ...init }));

    expect(got.clicks).toEqual([{ shift: false, alt: false, mod: false }]);
  });
});
