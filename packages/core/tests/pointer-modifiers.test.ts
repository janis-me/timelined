import { createTimeline, createView, type PointerDown, type PointerMove } from '@timelined/core';
import { describe, expect, it } from 'vitest';

/** A View with a Plugin whose handler takes every drag and every click, and keeps what it got. */
function setup() {
  const got: { downs: PointerDown[]; moves: PointerMove[]; clicks: { shift: boolean; alt: boolean; mod: boolean }[] } =
    {
      downs: [],
      moves: [],
      clicks: [],
    };
  const timeline = createTimeline({
    defaultItems: [{ id: 'a', start: 0, duration: 100 }],
    plugins: [
      {
        name: 'spy',
        pointerHandlers: [
          {
            drag: down => {
              got.downs.push(down);
              return { move: at => void got.moves.push(at), end: () => undefined, cancel: () => undefined };
            },
            click: ({ shift, alt, mod }) => {
              got.clicks.push({ shift, alt, mod });
              return true;
            },
          },
        ],
      },
    ],
  });
  const view = createView(timeline, { defaultViewport: { zoom: 1 } });
  view.setWidth(1000);
  return { view, got };
}

const target = { kind: 'item', id: 'a' } as const;

describe('the modifier keys of a pointer', () => {
  it('reach a drag handler with the press, and are all up without them', () => {
    const { view, got } = setup();

    view.input({ type: 'dragStart', target, x: 10, trackIndex: 0, shift: true, alt: true });
    view.input({ type: 'dragEnd', cancelled: true });
    view.input({ type: 'dragStart', target, x: 10, trackIndex: 0 });

    expect(got.downs.map(({ shift, alt, mod }) => ({ shift, alt, mod }))).toEqual([
      { shift: true, alt: true, mod: false },
      { shift: false, alt: false, mod: false },
    ]);
  });

  it('reach the session with each move', () => {
    const { view, got } = setup();
    view.input({ type: 'dragStart', target, x: 10, trackIndex: 0 });

    view.input({ type: 'dragMove', x: 20, trackIndex: 0, shift: true, alt: false, mod: true });

    expect(got.moves.map(({ shift, alt, mod }) => ({ shift, alt, mod }))).toEqual([
      { shift: true, alt: false, mod: true },
    ]);
  });

  it('stay as the last move had them when the View pans under a pointer that stands still', () => {
    const { view, got } = setup();
    view.input({ type: 'dragStart', target, x: 10, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 20, trackIndex: 0, alt: true });

    view.input({ type: 'pan', px: 50 });

    expect(got.moves.at(-1)?.alt).toBe(true);
  });

  it('reach a click handler, Alt too', () => {
    const { view, got } = setup();

    view.input({ type: 'click', target, x: 10, alt: true });

    expect(got.clicks).toEqual([{ shift: false, alt: true, mod: false }]);
  });
});
