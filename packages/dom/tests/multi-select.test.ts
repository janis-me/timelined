import { describe, expect, it } from 'vitest';
import { mountRegistered } from './fixtures/mount';

/** Both keys, so Mod is held on every platform. */
const MOD = { metaKey: true, ctrlKey: true };

function click(element: HTMLElement, init: MouseEventInit = {}): void {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
}

describe('a click on an Item with a modifier key', () => {
  it('adds the Item to the Selection with Mod', () => {
    const { timeline, a, b } = mountRegistered();
    click(a);

    click(b, MOD);

    expect(timeline.state.selection.get().ids).toEqual(['a', 'b']);
  });

  it('selects the range from the anchor with Shift', () => {
    const { timeline, a, b } = mountRegistered();
    click(b);

    click(a, { shiftKey: true });

    expect([...timeline.state.selection.get().ids].sort((x, y) => x.localeCompare(y))).toEqual(['a', 'b']);
  });
});

describe('a click on empty space with Shift', () => {
  it('keeps the Selection', () => {
    const { timeline, a, lane } = mountRegistered();
    click(a);

    click(lane, { shiftKey: true });

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });
});
