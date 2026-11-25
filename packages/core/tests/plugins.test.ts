import { createTimeline, type Plugin, type TimelineInstance } from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

declare module '@timelined/core' {
  interface Commands {
    /** A Command of a Plugin of this test. */
    hello: undefined;
  }
}

const duplicate = expect.objectContaining({ code: 'duplicate-plugin' });

/** A Plugin with a Command that counts its runs. */
function counter(name = 'counter') {
  const runs = vi.fn();
  const plugin: Plugin = { name, commands: { hello: { run: runs } } };
  return { plugin, runs };
}

describe('a Plugin', () => {
  it('adds its Command, from the plugins option', () => {
    const { plugin, runs } = counter();
    const timeline = createTimeline({ plugins: defaults => [...defaults, plugin] });

    timeline.commands.hello();

    expect(runs).toHaveBeenCalledOnce();
  });

  it('adds its Command with use, and takes it away with the function use returns', () => {
    const { plugin } = counter();
    const timeline = createTimeline();
    const remove = timeline.use(plugin);
    timeline.commands.hello();

    remove();

    expect(() => timeline.run({ command: 'hello' })).toThrow(expect.objectContaining({ code: 'unknown-command' }));
  });

  it('adds its Bindings after the defaults', () => {
    const timeline = createTimeline({
      plugins: defaults => [...defaults, { name: 'keys', bindings: [{ key: 'h', command: 'hello' }] }],
    });

    expect(timeline.getBindings().at(-1)).toEqual({ key: 'h', command: 'hello' });
  });

  it('replaces a Constraint of an earlier Plugin that has the same key', () => {
    const own = { key: 'duration', apply: () => null };
    const timeline = createTimeline({ plugins: defaults => [...defaults, { name: 'rules', constraints: [own] }] });

    expect(timeline.state.config.get().constraints.filter(constraint => constraint.key === 'duration')).toEqual([own]);
  });

  it('gives defaults for Item options, below the itemOptions of the Timeline', () => {
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 10 }],
      itemOptions: { movable: true },
      plugins: defaults => [...defaults, { name: 'locks', itemOptions: { movable: false, removable: false } }],
    });

    const { movable, removable } = timeline.getItemOptions('a');
    expect([movable, removable]).toEqual([true, false]);
  });

  it('gives Item types, whose options the itemTypes of the Timeline extend', () => {
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 10, type: 'clip' }],
      itemTypes: { clip: { options: { movable: false } } },
      plugins: defaults => [...defaults, { name: 'clips', itemTypes: { clip: { options: { removable: false } } } }],
    });

    const { movable, removable } = timeline.getItemOptions('a');
    expect([movable, removable]).toEqual([false, false]);
  });

  it('runs its beforeCommit hook in every Transaction', () => {
    const beforeCommit = vi.fn();
    const timeline = createTimeline({
      defaultItems: [{ id: 'a', start: 0, duration: 10 }],
      plugins: defaults => [...defaults, { name: 'watch', beforeCommit }],
    });

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(beforeCommit).toHaveBeenCalledOnce();
  });
});

describe('the list of Plugins', () => {
  it('replaces the defaults with a list', () => {
    const timeline = createTimeline({ plugins: [] });

    expect(timeline.state.config.get().plugins).toEqual([]);
  });

  it('takes a Plugin with the name of a default in its place', () => {
    const own: Plugin = { name: 'editing' };
    const timeline = createTimeline({ plugins: defaults => [...defaults, own] });

    expect(timeline.state.config.get().plugins.map(plugin => (plugin === own ? 'own' : plugin.name))).toEqual([
      'selection',
      'focus',
      'own',
      'grab',
      'playback',
      'snapping',
    ]);
  });

  it('keeps the same Plugin once', () => {
    const { plugin } = counter();
    const timeline = createTimeline({ plugins: defaults => [...defaults, plugin, plugin] });

    expect(timeline.state.config.get().plugins.filter(other => other === plugin)).toHaveLength(1);
  });

  it('throws for two Plugins with the same name', () => {
    const timeline = createTimeline({ plugins: defaults => [...defaults, counter().plugin, counter().plugin] });

    expect(() => timeline.state.config.get()).toThrow(duplicate);
  });

  it('follows a change of the plugins option', () => {
    const { plugin, runs } = counter();
    const timeline = createTimeline();

    timeline.setOptions({ plugins: defaults => [...defaults, plugin] });
    timeline.commands.hello();

    expect(runs).toHaveBeenCalledOnce();
  });
});

describe('the setup of a Plugin', () => {
  it('runs on mount, and not before', () => {
    const setup = vi.fn();
    const timeline = createTimeline({ plugins: defaults => [...defaults, { name: 'setup', setup }] });
    const before = setup.mock.calls.length;

    timeline.mount();

    expect([before, setup.mock.calls.length]).toEqual([0, 1]);
  });

  it('is undone by the function mount returns, and runs again on the next mount', () => {
    const undo = vi.fn();
    const setup = vi.fn(() => undo);
    const timeline = createTimeline({ plugins: defaults => [...defaults, { name: 'setup', setup }] });

    timeline.mount()();
    timeline.mount();

    expect([undo.mock.calls.length, setup.mock.calls.length]).toEqual([1, 2]);
  });

  it('stays while another owner still has the Timeline mounted', () => {
    const undo = vi.fn();
    const timeline = createTimeline({ plugins: defaults => [...defaults, { name: 'setup', setup: () => undo }] });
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
      plugins: defaults => [
        ...defaults,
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
    const timeline = createTimeline();

    expect([typeof timeline.commands.select, typeof (timeline.commands as Record<string, unknown>).then]).toEqual([
      'function',
      'undefined',
    ]);
  });

  it('list the names of their Commands', () => {
    expect(Object.keys(createTimeline().commands)).toContain('select');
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
    timeline.commands.hello();

    expect(runs).toHaveBeenCalledOnce();
  });
});

describe('the setups while a Timeline is mounted', () => {
  it('run again for a Plugin that is made again, after the old one is undone', () => {
    const undo = vi.fn();
    const setup = vi.fn(() => undo);
    const make = (): Plugin => ({ name: 'made', setup });
    const timeline = createTimeline({ plugins: defaults => [...defaults, make()] });
    timeline.mount();

    timeline.setOptions({ plugins: defaults => [...defaults, make()] });

    expect([undo.mock.calls.length, setup.mock.calls.length]).toEqual([1, 2]);
  });

  it('do not run again when a setup adds a Plugin', () => {
    const setup = vi.fn((own: TimelineInstance) => {
      own.use({ name: 'other' });
    });
    const adder: Plugin = { name: 'adder', setup };
    const timeline = createTimeline({ plugins: defaults => [...defaults, adder] });

    timeline.mount();

    expect(setup).toHaveBeenCalledOnce();
  });
});

describe('the beforeCommit hook of a Plugin', () => {
  it('still runs in a round after another hook changed the config', () => {
    const beforeCommit = vi.fn();
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 10 }] });
    timeline.beforeCommit(() => timeline.setOptions({ itemOptions: { movable: true } }));
    timeline.use({ name: 'watch', beforeCommit });

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(beforeCommit).toHaveBeenCalledOnce();
  });
});

describe('the default Plugins', () => {
  it('are selection, focus, editing, grab, playback and snapping', () => {
    expect(
      createTimeline()
        .state.config.get()
        .plugins.map(plugin => plugin.name),
    ).toEqual(['selection', 'focus', 'editing', 'grab', 'playback', 'snapping']);
  });

  it('leave out the Commands and Bindings of one that the plugins function leaves out', () => {
    const timeline = createTimeline({ plugins: defaults => defaults.filter(plugin => plugin.name !== 'editing') });

    expect([
      'move' in timeline.commands,
      timeline.getBindings().some(binding => binding.command === 'move'),
      'select' in timeline.commands,
    ]).toEqual([false, false, true]);
  });

  it('leave out the Constraints of editing with it', () => {
    const timeline = createTimeline({ plugins: defaults => defaults.filter(plugin => plugin.name !== 'editing') });

    expect(timeline.state.config.get().constraints).toEqual([]);
  });
});
