import { createTimeline, createView, frames, grabMode, type TimelineOptions } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const noMods = { shift: false, alt: false, mod: false, repeat: false };

/**
 * Frames, so a step is one frame and a large step ten. Two Tracks; `a` is on the first from 100 to 200, selected and
 * with the Focus, `b` on the second from 500 to 600.
 */
function setup(options: TimelineOptions = {}) {
  const timeline = createTimeline({
    timeModel: frames({ fps: 30 }),
    defaultTracks: [{ id: 't1' }, { id: 't2' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 100, duration: 100 },
      { id: 'b', trackId: 't2', start: 500, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
    ...options,
  });
  timeline.commands.focus({ id: 'a' });
  const view = createView(timeline, { defaultViewport: { zoom: 1 } });
  view.setWidth(1000);
  const press = (key: string, mods: Partial<typeof noMods & { code: string }> = {}): boolean =>
    view.input({ type: 'key', key, ...noMods, ...mods });
  const spanOf = (id: string) => {
    const item = timeline.getItem(id);
    return [item?.trackId, item?.start, item?.duration];
  };
  return { timeline, view, press, spanOf };
}

describe('the grab Command', () => {
  it('grabs the selected Items into a Gesture that moves them', () => {
    const { timeline } = setup();

    timeline.commands.grab({});

    expect([timeline.state.grab.get(), timeline.state.gesture.get()]).toEqual([
      { part: 'item' },
      { kind: 'move', ids: ['a'], delta: 0, trackDelta: 0 },
    ]);
  });

  it('grabs an edge into a Gesture that resizes them', () => {
    const { timeline } = setup();

    timeline.commands.grab({ part: 'end' });

    expect(timeline.state.gesture.get()).toEqual({ kind: 'resize', ids: ['a'], edge: 'end', delta: 0 });
  });

  it('selects the Item with the Focus first when it is not selected, as a drag does', () => {
    const { timeline } = setup({ defaultSelection: { kind: 'item', ids: ['b'] } });

    timeline.commands.grab({});

    expect(timeline.state.gesture.get()?.ids).toEqual(['a']);
  });

  it('changes nothing, not even the Selection, when the Item with the Focus is a Point and an edge is grabbed', () => {
    const { timeline } = setup();
    timeline.transact(tx => tx.addItem({ id: 'marker', trackId: 't1', start: 400 }));
    timeline.commands.focus({ id: 'marker' });

    expect([timeline.commands.grab({ part: 'end' }), timeline.state.selection.get().ids]).toEqual([false, ['a']]);
  });

  it('does nothing and leaves the key to the page without a Selection and a Focus', () => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 10 }] });

    expect([timeline.commands.grab({}), timeline.state.grab.get()]).toEqual([false, null]);
  });

  it('leaves no Gesture from before, which a drop would commit, when a Constraint rejects the grab', () => {
    const { timeline } = setup({
      constraints: defaults => [...defaults, { key: 'no-resize', apply: p => (p.kind === 'resize' ? null : p) }],
    });
    timeline.setGesture({ kind: 'move', delta: 30, trackDelta: 0 });

    const grabbed = timeline.commands.grab({ part: 'end' });

    expect([grabbed, timeline.state.grab.get(), timeline.state.gesture.get()]).toEqual([false, null, null]);
  });

  it('keeps the Selection when a Constraint rejects the grab', () => {
    const { timeline } = setup({
      defaultSelection: { kind: 'item', ids: ['b'] },
      constraints: defaults => [...defaults, { key: 'no-resize', apply: p => (p.kind === 'resize' ? null : p) }],
    });

    timeline.commands.grab({ part: 'end' });

    expect(timeline.state.selection.get().ids).toEqual(['b']);
  });

  it('commits the part grabbed before when it grabs another part, and goes on with the new one', () => {
    const { timeline, view, spanOf } = setup();
    timeline.commands.grab({});
    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);

    timeline.commands.grab({ part: 'end' });

    expect([spanOf('a'), timeline.state.grab.get()]).toEqual([['t1', 101, 100], { part: 'end' }]);
  });
});

describe('the grab state', () => {
  it('ends with the Gesture, for example when the Selection changes', () => {
    const { timeline } = setup();
    timeline.commands.grab({});

    timeline.commands.select({ ids: ['b'] });

    expect(timeline.state.grab.get()).toBeNull();
  });

  it('is not there for a Gesture of a drag', () => {
    const { timeline } = setup();

    timeline.setGesture({ kind: 'move', delta: 10, trackDelta: 0 });

    expect(timeline.state.grab.get()).toBeNull();
  });
});

describe('the grabStep Command', () => {
  it('moves the grabbed Items by a key step of the View', () => {
    const { timeline, view } = setup();
    timeline.commands.grab({});

    timeline.run({ command: 'grabStep', args: { direction: 'later', large: true } }, view);

    expect(timeline.state.gesture.get()?.delta).toBe(10);
  });

  it('adds up its steps', () => {
    const { timeline, view } = setup();
    timeline.commands.grab({});

    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);
    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);

    expect(timeline.state.gesture.get()?.delta).toBe(2);
  });

  it('moves the grabbed Items to the Track below and above', () => {
    const { timeline, view } = setup();
    timeline.commands.grab({});

    timeline.run({ command: 'grabStep', args: { direction: 'down' } }, view);

    expect(timeline.state.gesture.get()).toMatchObject({ trackDelta: 1 });
  });

  it('moves a grabbed edge, and not between Tracks', () => {
    const { timeline, view } = setup();
    timeline.commands.grab({ part: 'start' });

    timeline.run({ command: 'grabStep', args: { direction: 'earlier' } }, view);
    timeline.run({ command: 'grabStep', args: { direction: 'down' } }, view);

    expect(timeline.state.gesture.get()).toEqual({ kind: 'resize', ids: ['a'], edge: 'start', delta: -1 });
  });

  it('steps from the grid of the View to its next line, from where the edge is in the Preview', () => {
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 130, duration: 1000 }],
      defaultSelection: { kind: 'item', ids: ['a'] },
    });
    const view = createView(timeline, { defaultViewport: { zoom: 0.1 } });
    view.setWidth(1000);
    timeline.commands.grab({});

    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);
    const first = timeline.state.gesture.get()?.delta ?? 0;
    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);

    expect(130 + (timeline.state.gesture.get()?.delta ?? 0)).toBe(view.stepFrom(130 + first, 'later'));
  });

  it('does nothing and leaves the key to the page without a grab', () => {
    const { timeline, view } = setup();

    expect(timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view)).toBe(false);
  });
});

describe('the drop Command', () => {
  it('commits the grabbed change and ends the grab', () => {
    const { timeline, view, spanOf } = setup();
    timeline.commands.grab({});
    timeline.run({ command: 'grabStep', args: { direction: 'down' } }, view);

    timeline.commands.drop();

    expect([spanOf('a'), timeline.state.grab.get()]).toEqual([['t2', 100, 100], null]);
  });

  it('does nothing and leaves the key to the page without a grab', () => {
    const { timeline } = setup();

    expect(timeline.commands.drop()).toBe(false);
  });
});

describe('the default Bindings of the grab mode', () => {
  it.for([
    ['Alt+Enter', 'Enter', { alt: true }],
    ['F2', 'F2', {}],
  ] as const)('grab with %s', ([, key, mods]) => {
    const { timeline, press } = setup();

    press(key, mods);

    expect(timeline.state.grab.get()).toEqual({ part: 'item' });
  });

  it('pick the start edge, the end edge and the whole Item with the keys right of P', () => {
    const { timeline, press } = setup();
    press('Enter', { alt: true });
    const parts = [];

    for (const code of ['BracketLeft', 'BracketRight', 'Backslash']) {
      press('x', { code });
      parts.push(timeline.state.grab.get()?.part);
    }

    expect(parts).toEqual(['start', 'end', 'item']);
  });

  it('move with the arrow keys, by a large step with Shift, and drop with Enter', () => {
    const { press, spanOf } = setup();
    press('Enter', { alt: true });

    press('ArrowRight', { shift: true });
    press('ArrowLeft');
    press('ArrowDown');
    press('Enter');

    expect(spanOf('a')).toEqual(['t2', 109, 100]);
  });

  it('cancel with Escape', () => {
    const { timeline, press, spanOf } = setup();
    press('Enter', { alt: true });
    press('ArrowRight');

    press('Escape');

    expect([spanOf('a'), timeline.state.grab.get()]).toEqual([['t1', 100, 100], null]);
  });

  it('give the arrow keys no other job while grabbed: the Focus stays', () => {
    const { timeline, press } = setup();
    press('Enter', { alt: true });

    press('ArrowRight');

    expect(timeline.state.focus.get()?.id).toBe('a');
  });

  it('leave the keys of the grab mode unbound outside it', () => {
    const { press } = setup();

    expect(press('x', { code: 'BracketLeft' })).toBe(false);
  });
});

describe('a Binding with the grab mode in when', () => {
  it('runs only in the grab mode, and one without a mode only outside it', () => {
    const { timeline, press } = setup({
      bindings: [
        { key: 'p', command: 'play' },
        { key: 'g', command: 'grab', args: {} },
        { key: 'p', command: 'drop', when: grabMode },
      ],
    });
    press('g');

    press('p');

    expect([timeline.state.playing.get(), timeline.state.grab.get()]).toEqual([false, null]);
  });
});
