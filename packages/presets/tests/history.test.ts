import { createTimeline, createView, type TimelineOptions } from '@timelined/core';
import { historyPlugin } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const noMods = { shift: false, alt: false, mod: false, repeat: false };

/** `a` from 0 to 100, selected and with the Focus, with a mounted history Plugin. */
function setup(
  options: Parameters<typeof historyPlugin>[0] = {},
  timelineOptions: Omit<TimelineOptions, 'plugins' | 'bindings'> = {},
) {
  const plugin = historyPlugin(options);
  const timeline = createTimeline({
    defaultItems: [{ id: 'a', start: 0, duration: 100 }],
    defaultSelection: { kind: 'item', ids: ['a'] },
    ...timelineOptions,
    plugins: [...editorPreset(), plugin],
  });
  timeline.commands.focus({ id: 'a' });
  const unmount = timeline.mount();
  const start = () => timeline.getItem('a')?.start;
  return { plugin, timeline, unmount, start };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the history Plugin', () => {
  it('undoes a Transaction', () => {
    const { plugin, timeline, start } = setup();
    timeline.commands.move({ delta: 50 });

    plugin.undo();

    expect(start()).toBe(0);
  });

  it('redoes what it undid', () => {
    const { plugin, timeline, start } = setup();
    timeline.commands.move({ delta: 50 });
    plugin.undo();

    plugin.redo();

    expect(start()).toBe(50);
  });

  it('forgets what it could redo after a new change', () => {
    const { plugin, timeline } = setup();
    timeline.commands.move({ delta: 50 });
    plugin.undo();

    timeline.commands.move({ delta: 10 });

    expect(plugin.state.get()).toEqual({ canUndo: true, canRedo: false });
  });

  it('says what it can do', () => {
    const { plugin, timeline } = setup();
    const before = plugin.state.get();
    timeline.commands.move({ delta: 50 });

    expect([before, plugin.state.get()]).toEqual([
      { canUndo: false, canRedo: false },
      { canUndo: true, canRedo: false },
    ]);
  });

  it('tells a listener of its state when it changes', () => {
    const { plugin, timeline } = setup();
    const listener = vi.fn();
    plugin.state.subscribe(listener);

    timeline.commands.move({ delta: 50 });

    expect(listener).toHaveBeenCalledWith({ canUndo: true, canRedo: false });
  });

  it('tells a listener of its state nothing once it unsubscribed', () => {
    const { plugin, timeline } = setup();
    const listener = vi.fn();
    const unsubscribe = plugin.state.subscribe(listener);
    unsubscribe();

    timeline.commands.move({ delta: 50 });

    expect(listener).not.toHaveBeenCalled();
  });

  it('undoes and redoes with the history source, so it does not record itself', () => {
    const { plugin, timeline } = setup();
    const sources: string[] = [];
    timeline.on('transaction', transaction => sources.push(transaction.source));
    timeline.commands.move({ delta: 50 });

    plugin.undo();

    expect([sources, plugin.state.get()]).toEqual([['api', 'history'], { canUndo: false, canRedo: true }]);
  });

  it('keeps a change of another field made in between', () => {
    const { plugin, timeline } = setup();
    timeline.commands.move({ delta: 50 });
    timeline.transact(tx => tx.updateItem('a', { label: 'Renamed' }), { meta: { history: 'ignore' } });

    plugin.undo();

    expect([timeline.getItem('a')?.start, timeline.getItem('a')?.label]).toEqual([0, 'Renamed']);
  });

  it('keeps at most `limit` steps', () => {
    const { plugin, timeline, start } = setup({ limit: 2 });
    timeline.transact(tx => tx.updateItem('a', { start: 10 }));
    timeline.transact(tx => tx.updateItem('a', { start: 20 }));
    timeline.transact(tx => tx.updateItem('a', { start: 30 }));

    plugin.undo();
    plugin.undo();
    plugin.undo();

    expect(start()).toBe(10);
  });

  it('forgets everything with clear', () => {
    const { plugin, timeline } = setup();
    timeline.commands.move({ delta: 50 });

    plugin.clear();

    expect(plugin.state.get()).toEqual({ canUndo: false, canRedo: false });
  });

  it('does nothing and says so when there is nothing to undo', () => {
    const { plugin } = setup();

    expect([plugin.undo(), plugin.redo()]).toEqual([false, false]);
  });

  it('stops recording once the Timeline unmounts', () => {
    const { plugin, timeline, unmount } = setup();

    unmount();
    timeline.commands.move({ delta: 50 });

    expect(plugin.state.get().canUndo).toBe(false);
  });
});

describe('what the history Plugin records', () => {
  it('skips a change of another copy of the document', () => {
    const { plugin, timeline } = setup();

    timeline.transact(tx => tx.updateItem('a', { start: 10 }), { source: 'remote' });

    expect(plugin.state.get().canUndo).toBe(false);
  });

  it('skips a change whose meta says history: ignore', () => {
    const { plugin, timeline } = setup();

    timeline.transact(tx => tx.updateItem('a', { start: 10 }), { meta: { history: 'ignore' } });

    expect(plugin.state.get().canUndo).toBe(false);
  });

  it('types meta.history, so a value it does not know is a type error', () => {
    const { plugin, timeline } = setup();

    // @ts-expect-error: the history Plugin knows only 'ignore'.
    timeline.transact(tx => tx.updateItem('a', { start: 10 }), { meta: { history: 'skip' } });

    expect(plugin.state.get().canUndo).toBe(true);
  });
});

describe('the Selection after an undo or a redo', () => {
  const three = {
    defaultItems: [
      { id: 'a', start: 0, duration: 100 },
      { id: 'b', start: 200, duration: 100 },
      { id: 'c', start: 400, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a', 'b', 'c'] },
  } as const;

  it('is the one before the step after an undo, also when the step moved only some of the selected Items', () => {
    const { plugin, timeline } = setup({}, { ...three, itemTypes: { fixed: { options: { movable: false } } } });
    timeline.transact(tx => tx.updateItem('b', { type: 'fixed' }), { meta: { history: 'ignore' } });
    timeline.commands.move({ delta: 10 });
    timeline.commands.clearSelection();

    plugin.undo();

    expect(timeline.state.selection.get().ids).toEqual(['a', 'b', 'c']);
  });

  it('brings back the Items that an undo of a removal brings back', () => {
    const { plugin, timeline } = setup();
    timeline.commands.remove();

    plugin.undo();

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });

  it('is the one after the step after a redo', () => {
    const { plugin, timeline } = setup();
    timeline.transact(tx => {
      tx.addItem({ id: 'z', start: 500 });
      tx.setSelection({ kind: 'item', ids: ['z'] });
    });
    plugin.undo();
    const afterUndo = timeline.state.selection.get().ids;

    plugin.redo();

    expect([afterUndo, timeline.state.selection.get().ids]).toEqual([['a'], ['z']]);
  });
});

describe('the Selection that an undo restores', () => {
  it('leaves out Items that are gone since', () => {
    const { plugin, timeline } = setup();
    timeline.transact(tx => tx.addTrack({ id: 't' }));
    timeline.transact(tx => tx.removeItem('a'), { source: 'remote' });

    plugin.undo();

    expect(timeline.state.selection.get().ids).toEqual([]);
  });

  it('leaves out Items that are gone since also on a redo', () => {
    const { plugin, timeline } = setup();
    timeline.transact(tx => {
      tx.addItem({ id: 'z', start: 500 });
      tx.addTrack({ id: 't' });
      tx.setSelection({ kind: 'item', ids: ['a', 'z'] });
    });
    plugin.undo();
    timeline.transact(tx => tx.removeItem('a'), { source: 'remote' });

    plugin.redo();

    expect(timeline.state.selection.get().ids).toEqual(['z']);
  });
});

describe('the grouping of the history Plugin', () => {
  it('restores the Selection before the first change of a group on undo, and after the last on redo', () => {
    const { plugin, timeline } = setup(
      {},
      {
        defaultItems: [
          { id: 'a', start: 0, duration: 100 },
          { id: 'b', start: 500 },
        ],
      },
    );
    const edit = (start: number, ids: string[]) =>
      timeline.transact(
        tx => {
          tx.updateItem('a', { start });
          tx.setSelection({ kind: 'item', ids });
        },
        { source: 'user', command: 'nudge' },
      );
    edit(10, ['b']);
    edit(20, ['a', 'b']);
    const selected = () => timeline.state.selection.get().ids;

    plugin.undo();
    const afterUndo = selected();
    plugin.redo();

    expect([afterUndo, selected()]).toEqual([['a'], ['a', 'b']]);
  });

  it('makes one step of changes of the same Command of the user within 500 ms', () => {
    const { plugin, timeline, start } = setup();
    const view = createView(timeline);
    view.input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true });
    vi.advanceTimersByTime(300);
    view.input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true, repeat: true });

    plugin.undo();

    expect([start(), plugin.state.get().canUndo]).toEqual([0, false]);
  });

  it('makes two steps when the second comes later than 500 ms after the first', () => {
    const { plugin, timeline, start } = setup();
    const view = createView(timeline);
    view.input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true });
    const afterFirst = start();
    vi.advanceTimersByTime(600);
    view.input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true });

    plugin.undo();

    expect(start()).toBe(afterFirst);
  });

  it('makes two steps of changes of the user to other Items, also by the same Command within 500 ms', () => {
    const { plugin, timeline } = setup(
      {},
      {
        defaultItems: [
          { id: 'a', start: 0, duration: 100 },
          { id: 'b', start: 200, duration: 100 },
        ],
      },
    );
    const view = createView(timeline);
    timeline.run({ command: 'remove' }, view);
    timeline.run({ command: 'select', args: { ids: ['b'] } }, view);
    timeline.run({ command: 'remove' }, view);

    plugin.undo();

    expect([...timeline.state.items.get().keys()]).toEqual(['b']);
  });

  it('makes two steps of changes from code, also within 500 ms', () => {
    const { plugin, timeline } = setup();
    timeline.commands.move({ delta: 10 });
    timeline.commands.move({ delta: 10 });

    plugin.undo();

    expect(timeline.getItem('a')?.start).toBe(10);
  });

  it('makes two steps when a change that it does not record comes between, and keeps that change', () => {
    const { plugin, timeline, start } = setup();
    const view = createView(timeline);
    view.input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true });
    const afterFirst = start();
    timeline.transact(tx => tx.updateItem('a', { label: 'Intro' }), { source: 'remote' });
    view.input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true, repeat: true });

    plugin.undo();

    expect([start(), timeline.getItem('a')?.label]).toEqual([afterFirst, 'Intro']);
  });

  it('makes two steps when a change marked to be ignored comes between', () => {
    const { plugin, timeline, start } = setup();
    const view = createView(timeline);
    view.input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true });
    const afterFirst = start();
    timeline.transact(tx => tx.updateItem('a', { label: 'Intro' }), { meta: { history: 'ignore' } });
    view.input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true, repeat: true });

    plugin.undo();

    expect([start(), timeline.getItem('a')?.label]).toEqual([afterFirst, 'Intro']);
  });
});

describe('an undo that fails', () => {
  it('keeps its step when the Transaction throws, so it can be tried again', () => {
    const ids: { fail: boolean } = { fail: false };
    const { plugin, timeline, start } = setup(
      {},
      {
        createId: () => {
          if (ids.fail) {
            throw new Error('no id');
          }
          return 'id';
        },
      },
    );
    timeline.commands.move({ delta: 50 });
    ids.fail = true;
    expect(() => plugin.undo()).toThrow('no id');
    ids.fail = false;

    plugin.undo();

    expect([start(), plugin.state.get()]).toEqual([0, { canUndo: false, canRedo: true }]);
  });

  it('throws inside a Transaction, and nothing of the Transaction commits', () => {
    const { plugin, timeline, start } = setup();
    timeline.commands.move({ delta: 50 });

    expect(() =>
      timeline.transact(tx => {
        tx.updateItem('a', { label: 'Intro' });
        plugin.undo();
      }),
    ).toThrow(expect.objectContaining({ code: 'in-transaction' }));
    expect([start(), timeline.getItem('a')?.label, plugin.state.get().canUndo]).toEqual([50, undefined, true]);
  });

  it('writes nothing into the Transaction, also when the error is caught there', () => {
    const { plugin, timeline, start } = setup();
    timeline.commands.move({ delta: 50 });

    timeline.transact(tx => {
      tx.updateItem('a', { label: 'Intro' });
      try {
        plugin.undo();
      } catch {
        // The app goes on without the undo.
      }
    });

    expect([start(), timeline.getItem('a')?.label, plugin.state.get().canUndo]).toEqual([50, 'Intro', true]);
  });

  it('throws inside a Transaction also when its step changes nothing any more, and keeps the steps', () => {
    const { plugin, timeline } = setup();
    timeline.commands.move({ delta: 50 });
    timeline.transact(tx => tx.removeItem('a'), { source: 'remote' });

    expect(() => timeline.transact(() => plugin.undo())).toThrow(expect.objectContaining({ code: 'in-transaction' }));
    expect(plugin.state.get().canUndo).toBe(true);
  });
});

describe('the keys of the history Plugin', () => {
  it('undo with Mod and Z', () => {
    const { timeline, start } = setup();
    timeline.commands.move({ delta: 50 });

    createView(timeline).input({ type: 'key', key: 'z', ...noMods, mod: true });

    expect(start()).toBe(0);
  });

  it('redo with Shift, Mod and Z, and with Mod and Y', () => {
    const { timeline, start } = setup();
    timeline.commands.move({ delta: 50 });
    const view = createView(timeline);
    view.input({ type: 'key', key: 'z', ...noMods, mod: true });
    view.input({ type: 'key', key: 'z', ...noMods, mod: true, shift: true });
    const afterShift = start();
    view.input({ type: 'key', key: 'z', ...noMods, mod: true });

    view.input({ type: 'key', key: 'y', ...noMods, mod: true });

    expect([afterShift, start()]).toEqual([50, 50]);
  });

  it('are not there with bindings: false', () => {
    const { timeline } = setup({ bindings: false });

    expect(timeline.state.config.get().bindings.some(binding => binding.command === 'undo')).toBe(false);
  });
});

describe('the history Plugin with controlled Items', () => {
  it('undoes through the owner of the Items', () => {
    const onItemsChange = vi.fn();
    const { plugin, timeline } = setup(
      {},
      { items: [{ id: 'a', start: 0, duration: 100 }], defaultItems: undefined, onItemsChange },
    );
    timeline.commands.move({ delta: 50 });
    timeline.setOptions({ items: onItemsChange.mock.calls.at(-1)?.[0] });

    plugin.undo();

    expect(onItemsChange.mock.calls.at(-1)?.[0]).toEqual([{ id: 'a', start: 0, duration: 100 }]);
  });
});

describe('the history Plugin and its Timeline', () => {
  it('starts empty on another Timeline', () => {
    const { plugin, timeline, unmount } = setup();
    timeline.commands.move({ delta: 50 });
    unmount();
    const next = createTimeline({ plugins: [...editorPreset(), plugin] });

    next.mount();

    expect(plugin.state.get().canUndo).toBe(false);
  });

  it('reports an error when it is set up on a second Timeline while the first is mounted, and keeps its steps', () => {
    const { plugin, timeline } = setup();
    timeline.commands.move({ delta: 50 });
    const onError = vi.fn();
    const second = createTimeline({ plugins: [...editorPreset(), plugin], onError });

    second.mount();

    expect([onError.mock.calls[0]?.[0]?.code, plugin.state.get().canUndo]).toEqual(['invalid-argument', true]);
  });

  it('undoes nothing through the Commands of a second Timeline whose setup it refused', () => {
    const { plugin, timeline, start } = setup();
    timeline.commands.move({ delta: 50 });
    const second = createTimeline({ plugins: [...editorPreset(), plugin], onError: () => undefined });
    second.mount();

    const undone = second.commands.undo();

    expect([undone, start(), plugin.state.get().canUndo]).toEqual([false, 50, true]);
  });

  it('keeps its steps when the same Timeline is mounted again', () => {
    const { plugin, timeline, unmount } = setup();
    timeline.commands.move({ delta: 50 });

    unmount();
    timeline.mount();

    expect(plugin.state.get().canUndo).toBe(true);
  });

  it('cannot undo before the Timeline is mounted', () => {
    const plugin = historyPlugin();
    createTimeline({ plugins: [...editorPreset(), plugin] });

    expect(plugin.undo()).toBe(false);
  });
});

describe('the history Plugin around an undo', () => {
  it('does not let a change of the user after a redo join the step it redid', () => {
    const { plugin, timeline, start } = setup();
    const view = createView(timeline);
    view.input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true });
    const afterFirst = start();
    plugin.undo();
    plugin.redo();

    view.input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true });
    plugin.undo();

    expect(start()).toBe(afterFirst);
  });

  it('keeps the step it undid for a redo, when a listener makes a change of its own', () => {
    const { plugin, timeline } = setup();
    timeline.commands.move({ delta: 50 });
    const stop = timeline.on('transaction', transaction => {
      if (transaction.source === 'history') {
        timeline.transact(tx => tx.updateItem('a', { label: 'touched' }));
      }
    });

    plugin.undo();
    stop();
    plugin.undo();

    expect([plugin.state.get().canRedo, timeline.getItem('a')?.label]).toEqual([true, undefined]);
  });

  it('drops the steps that change nothing any more, and undoes the one before them', () => {
    const { plugin, timeline, start } = setup();
    timeline.commands.move({ delta: 50 });
    timeline.transact(tx => tx.addItem({ id: 'b', start: 500 }));
    timeline.transact(tx => tx.updateItem('b', { start: 600 }));
    timeline.transact(tx => tx.removeItem('b'), { meta: { history: 'ignore' } });

    plugin.undo();

    expect([start(), timeline.getItem('b')]).toEqual([0, undefined]);
  });

  it('undoes a change of Tracks', () => {
    const { plugin, timeline } = setup();
    timeline.transact(tx => tx.addTrack({ id: 't1' }));

    plugin.undo();

    expect(timeline.state.tracks.get().size).toBe(0);
  });
});
