import {
  createTimeline,
  createView,
  type Plugin,
  type PointerClick,
  type PointerDown,
  type PointerHandler,
  type PointerMove,
} from '@timelined/core';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';

/** One Item `a` from 100 to 200, a View of zoom 1 that shows the times 0 to 1000, and the Plugins after editorPreset. */
function setup(...plugins: Plugin[]) {
  const timeline = createTimeline({
    defaultItems: [{ id: 'a', start: 100, duration: 100 }],
    plugins: [...editorPreset(), ...plugins],
  });
  const view = createView(timeline, { defaultViewport: { zoom: 1 } });
  view.setWidth(1000);
  return { timeline, view };
}

const onItem = { type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 150, trackIndex: 0 } as const;

function session() {
  return {
    move: vi.fn<(at: PointerMove) => boolean | undefined>(),
    end: vi.fn<() => void>(),
    cancel: vi.fn<() => void>(),
  };
}

let count = 0;
const handlers = (...pointerHandlers: PointerHandler[]): Plugin => ({ name: `tool${++count}`, pointerHandlers });

describe('a drag handler of a Plugin', () => {
  it('takes a drag before the Plugins listed before it, so the Item does not move', () => {
    const tool = session();
    const { timeline, view } = setup(handlers({ drag: () => tool }));

    view.input(onItem);
    view.input({ type: 'dragMove', x: 250, trackIndex: 0 });
    view.input({ type: 'dragEnd', cancelled: false });

    expect([timeline.getItem('a')?.start, tool.end.mock.calls.length]).toEqual([100, 1]);
  });

  it('gets the press with its time and what it hit', () => {
    const drag = vi.fn((_start: PointerDown) => null);
    const { view } = setup(handlers({ drag }));

    view.input(onItem);

    expect(drag.mock.calls[0]?.[0]).toEqual({
      target: { kind: 'item', id: 'a' },
      x: 150,
      time: 150,
      trackIndex: 0,
      shift: false,
      alt: false,
      mod: false,
    });
  });

  it('leaves the drag to the Plugins before it when it returns null', () => {
    const { timeline, view } = setup(handlers({ drag: () => null }));

    view.input(onItem);
    view.input({ type: 'dragMove', x: 250, trackIndex: 0 });
    view.input({ type: 'dragEnd', cancelled: false });

    expect(timeline.getItem('a')?.start).toBe(200);
  });

  it('goes after the handler of a later Plugin', () => {
    const first = session();
    const second = session();
    const { view } = setup(handlers({ drag: () => first }), handlers({ drag: () => second }));

    view.input(onItem);

    expect(view.input({ type: 'dragMove', x: 250, trackIndex: 0 })).toBe(true);
    expect([first.move.mock.calls.length, second.move.mock.calls.length]).toEqual([0, 1]);
  });
});

describe('a drag session', () => {
  it('gets each move with its time, its Track and the modifier keys', () => {
    const tool = session();
    const { view } = setup(handlers({ drag: () => tool }));
    view.input(onItem);

    view.input({ type: 'dragMove', x: 300, trackIndex: 1, mod: true });

    expect(tool.move.mock.calls).toEqual([[{ x: 300, time: 300, trackIndex: 1, shift: false, alt: false, mod: true }]]);
  });

  it('gets the move again when the View pans under a pointer that stands still', () => {
    const tool = session();
    const { view } = setup(handlers({ drag: () => tool }));
    view.input(onItem);
    view.input({ type: 'dragMove', x: 300, trackIndex: 0 });

    view.panBy(100);

    expect(tool.move.mock.calls.at(-1)).toEqual([
      { x: 300, time: 400, trackIndex: 0, shift: false, alt: false, mod: false },
    ]);
  });

  it('is cancelled when the drag ends cancelled', () => {
    const tool = session();
    const { view } = setup(handlers({ drag: () => tool }));
    view.input(onItem);

    view.input({ type: 'dragEnd', cancelled: true });

    expect([tool.cancel.mock.calls.length, tool.end.mock.calls.length]).toEqual([1, 0]);
  });

  it('ends the drag when a move returns false, as after a key cancelled its edit', () => {
    const tool = session();
    tool.move.mockReturnValue(false);
    const { view } = setup(handlers({ drag: () => tool }));
    view.input(onItem);

    const moved = view.input({ type: 'dragMove', x: 300, trackIndex: 0 });
    view.input({ type: 'dragEnd', cancelled: false });

    expect([moved, tool.end.mock.calls.length]).toEqual([false, 0]);
  });
});

describe('a drag that starts while another one is still on', () => {
  it('cancels the session of the one before', () => {
    const first = session();
    const { view } = setup(handlers({ drag: () => first }));
    view.input(onItem);

    view.input(onItem);

    expect(first.cancel).toHaveBeenCalledOnce();
  });
});

describe('a click on the edge of an Item', () => {
  it('selects the Item, as a click on the Item does', () => {
    const { timeline, view } = setup();

    view.input({ type: 'click', target: { kind: 'itemEdge', id: 'a', edge: 'end' }, x: 199 });

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });
});

describe('a click handler of a Plugin', () => {
  it('takes a click before the Plugins listed before it', () => {
    const click = vi.fn((_event: PointerClick) => true);
    const { timeline, view } = setup(handlers({ click }));

    view.input({ type: 'click', target: { kind: 'item', id: 'a' }, x: 150, shift: true });

    expect([timeline.state.selection.get().ids, click.mock.calls[0]?.[0]]).toEqual([
      [],
      { target: { kind: 'item', id: 'a' }, x: 150, time: 150, shift: true, alt: false, mod: false },
    ]);
  });

  it('leaves the click to the Plugins before it when it returns false', () => {
    const { timeline, view } = setup(handlers({ click: () => false }));

    view.input({ type: 'click', target: { kind: 'item', id: 'a' }, x: 150 });

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });
});

describe('a press that no handler takes', () => {
  it('starts no drag', () => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 100, duration: 100 }], plugins: [] });
    const view = createView(timeline);

    expect(view.input(onItem)).toBe(false);
  });

  it('is a click that is not handled', () => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 100, duration: 100 }], plugins: [] });
    const view = createView(timeline);

    expect(view.input({ type: 'click', target: { kind: 'item', id: 'a' }, x: 0 })).toBe(false);
  });
});

describe('the press handler of a Plugin', () => {
  it('sees a click that a handler of a later Plugin takes', () => {
    const press = vi.fn((_event: PointerClick) => undefined);
    const { view } = setup(handlers({ press }), handlers({ click: () => true }));

    view.input({ type: 'click', target: { kind: 'empty' }, x: 400 });

    expect(press.mock.calls.map(([event]) => event)).toEqual([
      { target: { kind: 'empty' }, x: 400, time: 400, shift: false, alt: false, mod: false },
    ]);
  });

  it('sees the start of a drag that a handler of a later Plugin takes, with its time and what it hit', () => {
    const press = vi.fn((_event: PointerClick) => undefined);
    const { view } = setup(handlers({ press }), handlers({ drag: () => session() }));

    view.input(onItem);

    expect(press.mock.calls.map(([event]) => event)).toEqual([
      { target: { kind: 'item', id: 'a' }, x: 150, time: 150, shift: false, alt: false, mod: false },
    ]);
  });

  it('runs before the handler that takes the press', () => {
    const calls: string[] = [];
    const { view } = setup(
      handlers({
        press: () => {
          calls.push('press');
        },
      }),
      handlers({ click: () => calls.push('click') > 0 }),
    );

    view.input({ type: 'click', target: { kind: 'empty' }, x: 400 });

    expect(calls).toEqual(['press', 'click']);
  });

  it('does not see the moves and the end of a drag', () => {
    const press = vi.fn((_event: PointerClick) => undefined);
    const { view } = setup(handlers({ press }));
    view.input(onItem);

    view.input({ type: 'dragMove', x: 250, trackIndex: 0 });
    view.input({ type: 'dragEnd', cancelled: false });

    expect(press).toHaveBeenCalledOnce();
  });
});
