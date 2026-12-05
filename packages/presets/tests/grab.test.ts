import { createTimeline, createView, frames } from '@timelined/core';
import { editingPlugin, grabMode, grabPlugin } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';
import type { PresetOptions } from './fixtures/options';
import { showChange } from './fixtures/preview';

const noMods = { shift: false, alt: false, mod: false, repeat: false };

/**
 * Frames, so a step is one frame and a large step ten. Two Tracks; `a` is on the first from 100 to 200, selected and
 * with the Focus, `b` on the second from 500 to 600.
 */
function setup({ plugins = editorPreset(), ...options }: PresetOptions = {}) {
  const timeline = createTimeline({
    timeModel: frames({ fps: 30 }),
    defaultTracks: [{ id: 't1' }, { id: 't2' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 100, duration: 100 },
      { id: 'b', trackId: 't2', start: 500, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
    ...options,
    plugins,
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
  const grabbing = () => grabMode.active({ timeline, view });
  const shownA = () => timeline.state.preview.get()?.items.get('a');
  return { timeline, view, press, spanOf, grabbing, shownA };
}

describe('the grab Command', () => {
  it('grabs the selected Items into a Preview of a move, in the grab mode', () => {
    const { timeline, grabbing } = setup();

    timeline.commands.grab({});

    const shown = timeline.state.preview.get();
    expect([grabbing(), shown?.ids, shown?.meta?.command]).toEqual([true, ['a'], 'move']);
  });

  it('grabs an edge into a Preview that resizes them at that edge', () => {
    const { timeline, view, shownA } = setup();

    timeline.commands.grab({ part: 'end' });
    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);

    expect(shownA()).toEqual({ id: 'a', trackId: 't1', start: 100, duration: 101 });
  });

  it('selects the Item with the Focus first when it is not selected, as a drag does', () => {
    const { timeline } = setup({ defaultSelection: { kind: 'item', ids: ['b'] } });

    timeline.commands.grab({});

    expect(timeline.state.preview.get()?.ids).toEqual(['a']);
  });

  it('changes nothing, not even the Selection, when the Item with the Focus is a Point and an edge is grabbed', () => {
    const { timeline } = setup();
    timeline.transact(tx => tx.addItem({ id: 'marker', trackId: 't1', start: 400 }));
    timeline.commands.focus({ id: 'marker' });

    expect([timeline.commands.grab({ part: 'end' }), timeline.state.selection.get().ids]).toEqual([false, ['a']]);
  });

  it('does nothing and leaves the key to the page without a Selection and a Focus', () => {
    const timeline = createTimeline({ plugins: editorPreset(), defaultItems: [{ id: 'a', start: 0, duration: 10 }] });

    expect([timeline.commands.grab({}), timeline.state.preview.get()]).toEqual([false, null]);
  });

  it('leaves a Preview that it did not make alone when a Constraint rejects the grab', () => {
    const { timeline, grabbing } = setup({
      lists: {
        constraints: defaults => [...defaults, { key: 'no-resize', apply: p => (p.kind === 'resize' ? null : p) }],
      },
    });
    showChange(timeline, { kind: 'move', delta: 30, trackDelta: 0 });
    const before = timeline.state.preview.get();

    const grabbed = timeline.commands.grab({ part: 'end' });

    expect([grabbed, grabbing(), timeline.state.preview.get() === before]).toEqual([false, false, true]);
  });

  it('keeps the Selection when a Constraint rejects the grab', () => {
    const { timeline } = setup({
      defaultSelection: { kind: 'item', ids: ['b'] },
      lists: {
        constraints: defaults => [...defaults, { key: 'no-resize', apply: p => (p.kind === 'resize' ? null : p) }],
      },
    });

    timeline.commands.grab({ part: 'end' });

    expect(timeline.state.selection.get().ids).toEqual(['b']);
  });

  it('commits the part grabbed before when it grabs another part, and goes on with the new one', () => {
    const { timeline, view, spanOf, grabbing } = setup();
    timeline.commands.grab({});
    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);

    timeline.commands.grab({ part: 'end' });

    expect([spanOf('a'), grabbing(), timeline.state.preview.get()?.meta?.command]).toEqual([
      ['t1', 101, 100],
      true,
      'resize',
    ]);
  });

  it('keeps the grab of the part before, without a commit, when no grabbed Item can take the new part', () => {
    const { timeline, view, spanOf, grabbing, shownA } = setup({
      defaultItems: [{ id: 'a', trackId: 't1', start: 100 }],
    });
    timeline.commands.grab({});
    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);

    const grabbed = timeline.commands.grab({ part: 'end' });

    expect([grabbed, spanOf('a'), grabbing(), shownA()?.start]).toEqual([false, ['t1', 100, undefined], true, 101]);
  });

  it('commits the part grabbed before and grabs nothing when the Item cannot take the new part after that commit', () => {
    const { timeline, spanOf, grabbing } = setup({
      defaultTracks: [{ id: 't1' }, { id: 't2', itemOptions: { resizable: 'none' } }],
    });
    timeline.commands.grab({});
    timeline.commands.grabStep({ direction: 'down' });

    const grabbed = timeline.commands.grab({ part: 'end' });

    expect([grabbed, spanOf('a'), grabbing(), timeline.state.selection.get().ids]).toEqual([
      false,
      ['t2', 100, 100],
      false,
      ['a'],
    ]);
  });

  it('claims the grab mode with its Preview', () => {
    const { timeline } = setup();

    timeline.commands.grab({});

    expect(timeline.state.preview.get()?.keyMode).toBe(grabMode);
  });
});

describe('the grab mode', () => {
  it('stays on when the Selection changes', () => {
    const { timeline, grabbing } = setup();
    timeline.commands.grab({});

    timeline.commands.select({ ids: ['b'] });

    expect(grabbing()).toBe(true);
  });

  it('ends with its Preview, for example when a Transaction changes a grabbed Item', () => {
    const { timeline, grabbing } = setup();
    timeline.commands.grab({});

    timeline.transact(tx => tx.updateItem('a', { duration: 50 }));

    expect(grabbing()).toBe(false);
  });

  it('is off for a Preview that does not claim it', () => {
    const { timeline, grabbing } = setup();

    showChange(timeline, { kind: 'move', delta: 10, trackDelta: 0 });

    expect(grabbing()).toBe(false);
  });

  it('is on for a Preview of another Plugin that claims it, so a grab Plugin of the app can replace ours', () => {
    const { timeline, grabbing } = setup();

    timeline.setPreview({ ids: ['a'], write: tx => tx.updateItem('a', { start: 150 }), keyMode: grabMode });

    expect(grabbing()).toBe(true);
  });
});

describe('the grabStep Command', () => {
  it('moves the grabbed Items by a key step of the View', () => {
    const { timeline, view, shownA } = setup();
    timeline.commands.grab({});

    timeline.run({ command: 'grabStep', args: { direction: 'later', large: true } }, view);

    expect(shownA()?.start).toBe(110);
  });

  it('adds up its steps', () => {
    const { timeline, view, shownA } = setup();
    timeline.commands.grab({});

    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);
    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);

    expect(shownA()?.start).toBe(102);
  });

  it('moves the grabbed Items to the Track below and above', () => {
    const { timeline, view, shownA } = setup();
    timeline.commands.grab({});

    timeline.run({ command: 'grabStep', args: { direction: 'down' } }, view);

    expect(shownA()?.trackId).toBe('t2');
  });

  it('moves a grabbed edge, and not between Tracks', () => {
    const { timeline, view, shownA } = setup();
    timeline.commands.grab({ part: 'start' });

    timeline.run({ command: 'grabStep', args: { direction: 'earlier' } }, view);
    timeline.run({ command: 'grabStep', args: { direction: 'down' } }, view);

    expect(shownA()).toEqual({ id: 'a', trackId: 't1', start: 99, duration: 101 });
  });

  it('steps from the grid of the View to its next line, from where the edge is in the Preview', () => {
    const timeline = createTimeline({
      plugins: editorPreset(),
      defaultItems: [{ id: 'a', start: 130, duration: 1000 }],
      defaultSelection: { kind: 'item', ids: ['a'] },
    });
    const view = createView(timeline, { defaultViewport: { zoom: 0.1 } });
    view.setWidth(1000);
    timeline.commands.grab({});

    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);
    const first = timeline.state.preview.get()?.items.get('a')?.start;
    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);

    // The lines of the grid are 100 apart at this zoom.
    expect([first, timeline.state.preview.get()?.items.get('a')?.start]).toEqual([200, 300]);
  });

  it('does nothing and leaves the key to the page without a grab', () => {
    const { timeline, view } = setup();

    expect(timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view)).toBe(false);
  });
});

describe('the drop Command', () => {
  it('commits the grabbed change and ends the grab', () => {
    const { timeline, view, spanOf, grabbing } = setup();
    timeline.commands.grab({});
    timeline.run({ command: 'grabStep', args: { direction: 'down' } }, view);

    timeline.commands.drop();

    expect([spanOf('a'), grabbing()]).toEqual([['t2', 100, 100], false]);
  });

  it('does nothing and leaves the key to the page without a grab', () => {
    const { timeline } = setup();

    expect(timeline.commands.drop()).toBe(false);
  });
});

describe('the cancelGrab Command', () => {
  it('ends the grab without a change', () => {
    const { timeline, view, spanOf, grabbing } = setup();
    timeline.commands.grab({});
    timeline.run({ command: 'grabStep', args: { direction: 'down' } }, view);

    timeline.commands.cancelGrab();

    expect([spanOf('a'), grabbing(), timeline.state.preview.get()]).toEqual([['t1', 100, 100], false, null]);
  });

  it('does nothing and leaves the key to the page without a grab, and a Preview of another Plugin stays', () => {
    const { timeline } = setup();
    showChange(timeline, { kind: 'move', delta: 10, trackDelta: 0 });

    expect([timeline.commands.cancelGrab(), timeline.state.preview.get()?.items.get('a')?.start]).toEqual([false, 110]);
  });
});

describe('the default Bindings of the grab mode', () => {
  it.for([
    ['Alt+Enter', 'Enter', { alt: true }],
    ['F2', 'F2', {}],
  ] as const)('grab with %s', ([, key, mods]) => {
    const { press, grabbing } = setup();

    press(key, mods);

    expect(grabbing()).toBe(true);
  });

  it('pick the start edge, the end edge and the whole Item with the keys right of P', () => {
    const { timeline, press } = setup({
      plugins: editorPreset({ grab: grabPlugin({ messages: { part: ({ part }) => part } }) }),
    });
    press('Enter', { alt: true });
    const parts: string[] = [];
    timeline.on('announce', ({ message }) => parts.push(message));

    for (const code of ['BracketLeft', 'BracketRight', 'Backslash']) {
      press('x', { code });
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
    const { press, spanOf, grabbing } = setup();
    press('Enter', { alt: true });
    press('ArrowRight');

    press('Escape');

    expect([spanOf('a'), grabbing()]).toEqual([['t1', 100, 100], false]);
  });

  it('cancel with Escape and say so, also when the editing Plugin comes after the grab Plugin', () => {
    const { timeline, press } = setup({
      plugins: [
        ...editorPreset({ editing: false, grab: grabPlugin({ messages: { cancel: () => 'cancelled' } }) }),
        editingPlugin(),
      ],
    });
    press('Enter', { alt: true });
    const messages: string[] = [];
    timeline.on('announce', ({ message }) => messages.push(message));

    press('Escape');

    expect(messages).toEqual(['cancelled']);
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
    const { timeline, press, grabbing } = setup({
      bindings: [
        { key: 'p', command: 'play' },
        { key: 'g', command: 'grab', args: {} },
        { key: 'p', command: 'drop', when: grabMode },
      ],
    });
    press('g');

    press('p');

    expect([timeline.state.playing.get(), grabbing()]).toEqual([false, false]);
  });
});
