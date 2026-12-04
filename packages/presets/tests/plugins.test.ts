import { createTimeline, createView, type Item, type Plugin, type TimelineInstance } from '@timelined/core';
import type { FocusCommands } from '@timelined/plugins';
import { type EditorPresetOptions, editorPreset } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';

/** The Command of the Plugins of these tests. */
interface HelloCommands {
  hello: undefined;
}

const duplicate = expect.objectContaining({ code: 'duplicate-plugin' });

/** A Plugin with a Command that counts its runs. */
function counter(name = 'counter') {
  const runs = vi.fn();
  const plugin: Plugin<Item, HelloCommands> = { name, commands: { hello: { run: runs } } };
  return { plugin, runs };
}

describe('a Plugin', () => {
  it('adds its Command, from the plugins option', () => {
    const { plugin, runs } = counter();
    const timeline = createTimeline({ plugins: [plugin] });

    timeline.commands.hello();

    expect(runs).toHaveBeenCalledOnce();
  });

  it('adds its Command with use, and takes it away with the function use returns', () => {
    const { plugin } = counter();
    const timeline = createTimeline();
    const remove = timeline.use(plugin);
    timeline.run<HelloCommands>({ command: 'hello' });

    remove();

    expect(() => timeline.run<HelloCommands>({ command: 'hello' })).toThrow(
      expect.objectContaining({ code: 'unknown-command' }),
    );
  });

  it('adds its Bindings after those of the Plugins before it', () => {
    const timeline = createTimeline({
      plugins: [...editorPreset(), { name: 'keys', bindings: [{ key: 'h', command: 'hello' }] }],
    });

    expect(timeline.state.config.get().bindings.at(-1)).toEqual({ key: 'h', command: 'hello' });
  });

  it('replaces a Constraint of an earlier Plugin that has the same key', () => {
    const own = { key: 'duration', apply: () => null };
    const timeline = createTimeline({ plugins: [...editorPreset(), { name: 'rules', lists: { constraints: [own] } }] });

    expect(timeline.state.config.get().lists.constraints?.filter(constraint => constraint.key === 'duration')).toEqual([
      own,
    ]);
  });

  it('gives defaults for Item options, below the itemOptions of the Timeline', () => {
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 10 }],
      itemOptions: { movable: true },
      plugins: [{ name: 'locks', itemOptions: { movable: false, removable: false } }],
    });

    const { movable, removable } = timeline.getPartialItemOptions('a');
    expect([movable, removable]).toEqual([true, false]);
  });

  it('gives Item types, whose options the itemTypes of the Timeline extend', () => {
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 10, type: 'clip' }],
      itemTypes: { clip: { options: { movable: false } } },
      plugins: [{ name: 'clips', itemTypes: { clip: { options: { removable: false } } } }],
    });

    const { movable, removable } = timeline.getPartialItemOptions('a');
    expect([movable, removable]).toEqual([false, false]);
  });

  it('runs its beforeCommit hook in every Transaction', () => {
    const beforeCommit = vi.fn();
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 10 }],
      plugins: [{ name: 'watch', beforeCommit }],
    });

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(beforeCommit).toHaveBeenCalledOnce();
  });
});

describe('the list of Plugins', () => {
  it('is empty without the option: a Timeline adds no Plugin by itself', () => {
    const timeline = createTimeline();

    expect([timeline.state.config.get().plugins, Object.keys(timeline.commands)]).toEqual([[], []]);
  });

  it('throws for a Plugin with the name of one in the list, also one of editorPreset', () => {
    const timeline = createTimeline({ plugins: [...editorPreset(), { name: 'editing' }] });

    expect(() => timeline.state.config.get()).toThrow(duplicate);
  });

  it('keeps the same Plugin once', () => {
    const { plugin } = counter();
    const timeline = createTimeline({ plugins: [plugin, plugin] });

    expect(timeline.state.config.get().plugins.filter(other => other === plugin)).toHaveLength(1);
  });

  it('throws for two Plugins with the same name', () => {
    const timeline = createTimeline({ plugins: [counter().plugin, counter().plugin] });

    expect(() => timeline.state.config.get()).toThrow(duplicate);
  });

  it('follows a change of the plugins option', () => {
    const { plugin, runs } = counter();
    const timeline = createTimeline();

    timeline.setOptions({ plugins: [plugin] });
    timeline.run<HelloCommands>({ command: 'hello' });

    expect(runs).toHaveBeenCalledOnce();
  });
});

describe('the setup of a Plugin', () => {
  it('runs on mount, and not before', () => {
    const setup = vi.fn();
    const timeline = createTimeline({ plugins: [{ name: 'setup', setup }] });
    const before = setup.mock.calls.length;

    timeline.mount();

    expect([before, setup.mock.calls.length]).toEqual([0, 1]);
  });

  it('is undone by the function mount returns, and runs again on the next mount', () => {
    const undo = vi.fn();
    const setup = vi.fn(() => undo);
    const timeline = createTimeline({ plugins: [{ name: 'setup', setup }] });

    timeline.mount()();
    timeline.mount();

    expect([undo.mock.calls.length, setup.mock.calls.length]).toEqual([1, 2]);
  });

  it('stays while another owner still has the Timeline mounted', () => {
    const undo = vi.fn();
    const timeline = createTimeline({ plugins: [{ name: 'setup', setup: () => undo }] });
    const first = timeline.mount();
    const second = timeline.mount();

    first();
    first();
    const whileSecond = undo.mock.calls.length;
    second();

    expect([whileSecond, undo.mock.calls.length]).toEqual([0, 1]);
  });

  it('runs at once for a Plugin that use adds to a mounted Timeline, and is undone when it is removed', () => {
    const undo = vi.fn();
    const timeline = createTimeline();
    timeline.mount();

    const remove = timeline.use({ name: 'late', setup: () => undo });
    remove();

    expect(undo).toHaveBeenCalledOnce();
  });

  it('gives an error it throws to onError, and the other Plugins still set up', () => {
    const onError = vi.fn();
    const setup = vi.fn();
    const timeline = createTimeline({
      onError,
      plugins: [
        ...editorPreset(),
        {
          name: 'broken',
          setup: () => {
            throw new Error('broken');
          },
        },
        { name: 'fine', setup },
      ],
    });

    timeline.mount();

    expect([onError.mock.calls.length, setup.mock.calls.length]).toEqual([1, 1]);
  });
});

describe('the commands of a Timeline', () => {
  it('have a function only for a Command that is there', () => {
    const timeline = createTimeline({ plugins: editorPreset() });

    expect([typeof timeline.commands.select, typeof (timeline.commands as Record<string, unknown>).then]).toEqual([
      'function',
      'undefined',
    ]);
  });

  it('list the names of their Commands', () => {
    expect(Object.keys(createTimeline({ plugins: editorPreset() }).commands)).toContain('select');
  });
});

describe('the config of a Timeline', () => {
  it('stays the same object when the options that it is made from do not change', () => {
    const timeline = createTimeline({ itemOptions: { movable: false } });
    const before = timeline.state.config.get();

    timeline.setOptions({ onError: () => undefined });

    expect(timeline.state.config.get()).toBe(before);
  });
});

describe('a mistake in the list of Plugins', () => {
  it('makes use throw, and changes nothing', () => {
    const timeline = createTimeline();
    timeline.use(counter().plugin);

    expect(() => timeline.use(counter().plugin)).toThrow(duplicate);
    expect(
      timeline.state.config
        .get()
        .plugins.map(plugin => plugin.name)
        .at(-1),
    ).toBe('counter');
  });
});

describe('the remover of use', () => {
  it('removes only its own entry when the same Plugin was added twice', () => {
    const { plugin, runs } = counter();
    const timeline = createTimeline();
    const first = timeline.use(plugin);
    timeline.use(plugin);

    first();
    timeline.run<HelloCommands>({ command: 'hello' });

    expect(runs).toHaveBeenCalledOnce();
  });
});

describe('the setups while a Timeline is mounted', () => {
  it('run again for a Plugin that is made again, after the old one is undone', () => {
    const undo = vi.fn();
    const setup = vi.fn(() => undo);
    const make = (): Plugin => ({ name: 'made', setup });
    const timeline = createTimeline({ plugins: [make()] });
    timeline.mount();

    timeline.setOptions({ plugins: [make()] });

    expect([undo.mock.calls.length, setup.mock.calls.length]).toEqual([1, 2]);
  });

  it('do not run again when a setup adds a Plugin', () => {
    const setup = vi.fn((own: TimelineInstance) => {
      own.use({ name: 'other' });
    });
    const adder: Plugin = { name: 'adder', setup };
    const timeline = createTimeline({ plugins: [adder] });

    timeline.mount();

    expect(setup).toHaveBeenCalledOnce();
  });

  it('do not run for a Plugin that an earlier setup took out', () => {
    const later = vi.fn();
    const b: Plugin = { name: 'b', setup: later };
    const a: Plugin = { name: 'a', setup: own => own.setOptions({ plugins: [a] }) };
    const timeline = createTimeline({ plugins: [a, b] });

    timeline.mount();

    expect(later).not.toHaveBeenCalled();
  });

  it('see the Items that the same setOptions gives', () => {
    const timeline = createTimeline<Item>({ items: [] });
    timeline.mount();
    const focus: Plugin = { name: 'focus-first', setup: own => own.setFocus('a') };

    timeline.setOptions({ items: [{ id: 'a', start: 0, duration: 10 }], plugins: [focus] });

    expect(timeline.state.focus.get()?.id).toBe('a');
  });
});

describe('the beforeCommit hook of a Plugin', () => {
  it('runs from the next round on when a hook adds it during a Transaction', () => {
    const added = vi.fn();
    const timeline = createTimeline<Item>({ defaultItems: [{ id: 'a', start: 0, duration: 10 }] });
    let once = false;
    timeline.use({
      name: 'adder',
      beforeCommit: tx => {
        if (!once) {
          once = true;
          timeline.use({ name: 'added', beforeCommit: added });
          tx.updateItem('a', { label: 'changed' });
        }
      },
    });

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(added).toHaveBeenCalled();
  });

  it('still runs in a round after another hook changed the config', () => {
    const beforeCommit = vi.fn();
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 10 }] });
    timeline.use({ name: 'options', beforeCommit: () => timeline.setOptions({ itemOptions: { movable: true } }) });
    timeline.use({ name: 'watch', beforeCommit });

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(beforeCommit).toHaveBeenCalledOnce();
  });
});

describe('the Plugins of editorPreset', () => {
  it('leave out the Commands and Bindings of one whose slot is false', () => {
    const timeline = createTimeline({ plugins: editorPreset({ editing: false }) });

    expect([
      'move' in timeline.commands,
      timeline.state.config.get().bindings.some(binding => binding.command === 'move'),
      'select' in timeline.commands,
    ]).toEqual([false, false, true]);
  });

  it('leave out the Constraints of editing with it', () => {
    const timeline = createTimeline({ plugins: editorPreset({ editing: false }) });

    expect(timeline.state.config.get().lists.constraints).toBeUndefined();
  });
});

describe('a View of a Timeline without one Plugin of editorPreset', () => {
  /** `a` from 0 to 1000, selected, on a Timeline without the Plugin `left`. */
  function without<TLeft extends keyof EditorPresetOptions>(left: TLeft) {
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 1000 }],
      defaultSelection: { kind: 'item', ids: ['a'] },
      plugins: editorPreset({ [left]: false } as Record<TLeft, false>),
    });
    if ('focus' in timeline.commands) {
      timeline.run<FocusCommands>({ command: 'focus', args: { id: 'a' } });
    }
    return { timeline, view: createView(timeline) };
  }

  it('starts no drag on an Item without editing', () => {
    const { view } = without('editing');

    expect(view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 0, trackIndex: 0 })).toBe(false);
  });

  it('leaves a key of a Command that is not there to the page', () => {
    const { view } = without('editing');

    expect(view.input({ type: 'key', key: 'Delete', shift: false, alt: false, mod: false, repeat: false })).toBe(false);
  });

  it('takes a click on an Item without selection, and the Selection stays', () => {
    const { timeline, view } = without('selection');
    view.input({ type: 'click', target: { kind: 'item', id: 'a' }, x: 0 });

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });

  it('starts no drag on an Item that is not selected without selection, which would drag the others', () => {
    const timeline = createTimeline({
      defaultItems: [
        { id: 'a', start: 0, duration: 100 },
        { id: 'b', start: 200, duration: 100 },
      ],
      defaultSelection: { kind: 'item', ids: ['a'] },
      plugins: editorPreset({ selection: false }),
    });
    const view = createView(timeline);

    expect(view.input({ type: 'dragStart', target: { kind: 'item', id: 'b' }, x: 200, trackIndex: 0 })).toBe(false);
  });

  it('does not move the Clock with a click on the Ruler without playback', () => {
    const { timeline, view } = without('playback');

    view.input({ type: 'click', target: { kind: 'ruler' }, x: 500 });

    expect(timeline.now()).toBe(0);
  });
});

describe('the Plugins of editorPreset that are left on without the others', () => {
  /** `a` and `b` on one Track, `a` with the Focus, nothing selected, without the Plugin `left`. */
  function without<TLeft extends keyof EditorPresetOptions>(left: TLeft) {
    const timeline = createTimeline({
      defaultItems: [
        { id: 'a', start: 0, duration: 100 },
        { id: 'b', start: 200, duration: 100 },
      ],
      plugins: editorPreset({ [left]: false } as Record<TLeft, false>),
    });
    timeline.run<FocusCommands>({ command: 'focus', args: { id: 'a' } });
    return timeline;
  }

  it('move the Focus without selection, and select nothing', () => {
    const timeline = without('selection');

    timeline.commands.focusNext({ direction: 'next' });

    expect([timeline.state.focus.get()?.id, timeline.state.selection.get().ids]).toEqual(['b', []]);
  });

  it('move the Focus with extend without selection, and do not throw', () => {
    const timeline = without('selection');

    timeline.commands.focusNext({ direction: 'next', extend: true });

    expect(timeline.state.focus.get()?.id).toBe('b');
  });

  it('do not grab without editing, which would edit the Items', () => {
    const timeline = without('editing');

    expect(timeline.commands.grab({})).toBe(false);
  });

  it('leave cancel to editing: the grab Plugin cancels only its own grab', () => {
    const timeline = without('editing');

    expect(['cancel' in timeline.commands, 'cancelGrab' in timeline.commands]).toEqual([false, true]);
  });
});

describe('the config with a new list of Plugins', () => {
  it('stays the same object when the list has the same Plugins', () => {
    const plugins = editorPreset();
    const timeline = createTimeline({ plugins });
    const before = timeline.state.config.get();

    timeline.setOptions({ plugins: [...plugins] });

    expect(timeline.state.config.get()).toBe(before);
  });

  it('follows a list with other Plugins, without the Commands of one it leaves out', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    const before = timeline.state.config.get();

    timeline.setOptions({ plugins: editorPreset({ playback: false }) });

    expect([
      timeline.state.config.get() === before,
      'play' in timeline.commands,
      'select' in timeline.commands,
    ]).toEqual([false, false, true]);
  });
});
