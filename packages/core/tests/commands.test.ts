import { type CommandCall, createTimeline, createView } from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

declare module '@timelined/core' {
  interface Commands {
    /** A Command of this test. */
    selectFirst: { count: number };
    notRegistered: undefined;
  }
}

function timelineWithTwoItems() {
  return createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 1000 },
      { id: 'b', start: 2000, duration: 1000 },
    ],
    plugins: defaults => [
      ...defaults,
      {
        name: 'app',
        commands: {
          selectFirst: {
            run({ timeline }, { count }) {
              const ids = [...timeline.state.items.get().keys()].slice(0, count);
              if (ids.length === 0) {
                return false;
              }
              timeline.commands.select({ ids });
              return true;
            },
          },
        },
      },
    ],
  });
}

describe('a Command', () => {
  it('returns true when it did something', () => {
    const timeline = timelineWithTwoItems();

    expect(timeline.commands.select({ ids: ['a'] })).toBe(true);
  });

  it('runs from a call that is data', () => {
    const timeline = timelineWithTwoItems();
    const call: CommandCall = { command: 'select', args: { ids: ['b'] } };

    timeline.run(call);

    expect(timeline.state.selection.get().ids).toEqual(['b']);
  });
});

describe('a Command of the app', () => {
  it('is a function on the commands of the Timeline', () => {
    const timeline = timelineWithTwoItems();

    timeline.commands.selectFirst({ count: 2 });

    expect(timeline.state.selection.get().ids).toEqual(['a', 'b']);
  });

  it('returns false when its run returns false', () => {
    const timeline = timelineWithTwoItems();

    expect(timeline.commands.selectFirst({ count: 0 })).toBe(false);
  });

  it('gets no View when it is called from code', () => {
    const run = vi.fn();
    const timeline = createTimeline({
      plugins: defaults => [...defaults, { name: 'app', commands: { selectFirst: { run } } }],
    });

    timeline.commands.selectFirst({ count: 1 });

    expect(run).toHaveBeenCalledWith({ timeline, view: null }, { count: 1 });
  });

  it('gets the View that it is run with', () => {
    const run = vi.fn();
    const timeline = createTimeline({
      plugins: defaults => [...defaults, { name: 'app', commands: { selectFirst: { run } } }],
    });
    const view = createView(timeline);

    timeline.run({ command: 'selectFirst', args: { count: 1 } }, view);

    expect(run).toHaveBeenCalledWith({ timeline, view }, { count: 1 });
  });

  it('replaces the Command of the core with its name', () => {
    const timeline = createTimeline({
      defaultSelection: { kind: 'item', ids: ['a'] },
      defaultItems: [{ id: 'a', start: 0 }],
      plugins: defaults => [...defaults, { name: 'app', commands: { clearSelection: { run: () => false } } }],
    });

    timeline.commands.clearSelection();

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });
});

describe('a Command that is not registered', () => {
  it('throws when it is run', () => {
    const timeline = createTimeline();

    expect(() => timeline.run({ command: 'notRegistered' })).toThrow(
      expect.objectContaining({ code: 'unknown-command' }),
    );
  });
});

describe('a Command that a key runs', () => {
  const press = { type: 'key', key: 'f', shift: false, alt: false, mod: false, repeat: false } as const;

  it('gets the View that the key came through', () => {
    const run = vi.fn();
    const timeline = createTimeline({
      plugins: defaults => [...defaults, { name: 'app', commands: { selectFirst: { run } } }],
      bindings: [{ key: 'f', command: 'selectFirst', args: { count: 1 } }],
    });
    const view = createView(timeline);

    view.input(press);

    expect(run).toHaveBeenCalledWith({ timeline, view }, { count: 1 });
  });

  it('leaves the key to the page when it returns false', () => {
    const timeline = createTimeline({
      plugins: defaults => [...defaults, { name: 'app', commands: { selectFirst: { run: () => false } } }],
      bindings: [{ key: 'f', command: 'selectFirst', args: { count: 1 } }],
    });

    expect(createView(timeline).input(press)).toBe(false);
  });
});

describe('the Bindings of the config', () => {
  it('gives the Bindings of the Plugins in list order without the option', () => {
    const timeline = createTimeline({
      plugins: [
        { name: 'one', bindings: [{ key: 'x', command: 'remove' }] },
        { name: 'two', bindings: [{ key: 'y', command: 'play' }] },
      ],
    });

    expect(timeline.state.config.get().bindings.map(binding => binding.key)).toEqual(['x', 'y']);
  });

  it('gives what the function of the option made of the defaults', () => {
    const timeline = createTimeline({ bindings: defaults => [...defaults, { key: 'x', command: 'remove' }] });

    expect(timeline.state.config.get().bindings.at(-1)).toEqual({ key: 'x', command: 'remove' });
  });
});
