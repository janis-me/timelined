import { type AnyItem, type AnyPlugin, createTimeline, createView, type Plugin } from '@timelined/core';
import {
  type EditorPreset,
  type EditorPresetOptions,
  editorPreset,
  type FocusCommands,
  focusPlugin,
  playbackPlugin,
  type SelectionCommands,
} from '@timelined/presets';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

/** The Commands of a Plugin of an app in these tests. */
interface RazorCommands {
  cut: { at: number };
}

const razor = (): Plugin<AnyItem, RazorCommands> => ({ name: 'razor', commands: { cut: { run: () => true } } });

describe('the Commands of a Timeline', () => {
  it('are those of the Plugins of its list, with their arguments', () => {
    const timeline = createTimeline({ plugins: [...editorPreset(), razor()] });

    expectTypeOf(timeline.commands.cut).toEqualTypeOf<(args: { at: number }) => boolean>();
    expectTypeOf(timeline.commands.cancelGrab).toEqualTypeOf<() => boolean>();
    expect(['cut' in timeline.commands, 'cancelGrab' in timeline.commands]).toEqual([true, true]);
  });

  it('leave out those of a slot of editorPreset that is false', () => {
    const timeline = createTimeline({ plugins: editorPreset({ playback: false }) });

    // @ts-expect-error the playback Plugin is not in the list
    expect(timeline.commands.play).toBeUndefined();
  });

  it('are none without Plugins', () => {
    const timeline = createTimeline();

    // @ts-expect-error a Timeline without Plugins has no Commands
    expect(timeline.commands.select).toBeUndefined();
  });

  it('check the argument of a call that is data against the list', () => {
    const timeline = createTimeline({ plugins: [playbackPlugin()] });

    // @ts-expect-error a time is a number
    expect(() => timeline.run({ command: 'seek', args: { time: 'later' } })).toThrow();
  });

  it('keep those of the typed Plugins of a list that also has an AnyPlugin, whose Commands are not known', () => {
    const unknown: AnyPlugin = { name: 'unknown' };
    const timeline = createTimeline({ plugins: [playbackPlugin(), unknown] });

    expectTypeOf(timeline.commands.seek).toEqualTypeOf<(args: { time: number }) => boolean>();
    // @ts-expect-error the Commands of an AnyPlugin are not known
    expect(timeline.commands.cut).toBeUndefined();
  });

  it('are those of a list that may be undefined, as a function that passes it on gives', () => {
    const make = (plugins?: EditorPreset) => createTimeline({ plugins });

    expectTypeOf(make().commands.select).toEqualTypeOf<(args: { ids: readonly string[] }) => boolean>();
    expect(Object.keys(make().commands)).toEqual([]);
  });

  it('are those of the list named with the Item type, which TypeScript does not infer when the Item type is given', () => {
    const plugins = [playbackPlugin()];
    const timeline = createTimeline<AnyItem, typeof plugins>({ plugins });

    expectTypeOf(timeline.commands.seek).toEqualTypeOf<(args: { time: number }) => boolean>();
    expect('seek' in timeline.commands).toBe(true);
  });

  it('leave out those of a slot of editorPreset that may be false', () => {
    const options: EditorPresetOptions = Math.random() > 2 ? {} : { playback: false };
    const timeline = createTimeline({ plugins: editorPreset(options) });

    // @ts-expect-error the playback Plugin may be left out
    expect(timeline.commands.play).toBeUndefined();
  });

  it('leave out those of a slot of editorPreset that may hold a Plugin of the app or not', () => {
    const make = (playback?: Plugin<AnyItem, { stop: undefined }>) =>
      createTimeline({ plugins: editorPreset({ playback }) });

    // @ts-expect-error the playback Plugin may be replaced
    expect(make({ name: 'stop' }).commands.play).toBeUndefined();
  });

  it('take an argument that is a union, such as a boolean', () => {
    const loop: Plugin<AnyItem, { loop: boolean }> = { name: 'loop', commands: { loop: { run: () => true } } };
    const timeline = createTimeline({ plugins: [loop] });

    expectTypeOf(timeline.commands.loop).toEqualTypeOf<(args: boolean) => boolean>();
    expect(timeline.commands.loop(true)).toBe(true);
  });

  it('do not have one that use adds, which runs with its interface named', () => {
    const timeline = createTimeline({ plugins: [playbackPlugin()] });
    timeline.use(razor());

    expect(timeline.run<RazorCommands>({ command: 'cut', args: { at: 10 } })).toBe(true);
  });
});

describe('a list of Plugins that disagree on a Command', () => {
  it('does not compile when a Plugin uses a Command with other arguments than the one that brings it', () => {
    const run = vi.fn(() => true);
    const selection: Plugin<AnyItem, { select: { id: string } }> = { name: 'selection', commands: { select: { run } } };
    // @ts-expect-error the focus Plugin runs select with { ids }
    const timeline = createTimeline({ plugins: [selection, focusPlugin()], defaultItems: [{ id: 'a', start: 0 }] });

    timeline.run<FocusCommands>({ command: 'focusNext', args: { direction: 'next' } });

    expect(run).toHaveBeenCalledWith({ timeline, view: null }, { ids: ['a'] });
  });

  it('compiles when the Plugin that brings a Command takes more than its user passes', () => {
    const selection: Plugin<AnyItem, { select: { ids: readonly string[]; extend?: boolean } }> = {
      name: 'selection',
      commands: { select: { run: () => true } },
    };
    const timeline = createTimeline({ plugins: [selection, focusPlugin()] });

    expectTypeOf(timeline.commands.select).toEqualTypeOf<
      (args: { ids: readonly string[]; extend?: boolean }) => boolean
    >();
    expect('select' in timeline.commands).toBe(true);
  });

  it('does not compile when the Plugin that brings a Command may change what its user passes as readonly', () => {
    const selection: Plugin<AnyItem, { select: { ids: string[] } }> = {
      name: 'selection',
      commands: { select: { run: () => true } },
    };

    // @ts-expect-error the focus Plugin passes readonly ids, which this select could change
    expect(createTimeline({ plugins: [selection, focusPlugin()] }).state.config.get().plugins).toHaveLength(2);
  });

  it('does not compile when a Plugin after the spread of editorPreset brings one of its Commands with other arguments', () => {
    const select: Plugin<AnyItem, { select: { id: string } }> = {
      name: 'own',
      commands: { select: { run: () => true } },
    };

    // @ts-expect-error the selection Plugin of the preset brings select with { ids }
    expect(createTimeline({ plugins: [...editorPreset(), select] }).state.config.get().plugins).toHaveLength(7);
  });

  it('does not compile when two Plugins bring one Command with other arguments, of which the later one runs', () => {
    const run = vi.fn(() => true);
    const one: Plugin<AnyItem, { cut: { at: string } }> = { name: 'one', commands: { cut: { run } } };
    // @ts-expect-error razor brings cut with { at: number }
    const timeline = createTimeline({ plugins: [one, razor()] });

    timeline.run<RazorCommands>({ command: 'cut', args: { at: 0 } });

    expect(run).not.toHaveBeenCalled();
  });
});

describe('the bindings option', () => {
  it('names only Commands of the list, with their arguments, and a key of another one goes to the page', () => {
    const timeline = createTimeline({
      plugins: [razor()],
      bindings: [
        { key: 'c', command: 'cut', args: { at: 0 } },
        // @ts-expect-error no Plugin of the list brings play
        { key: 'p', command: 'play' },
      ],
    });

    expect(
      createView(timeline).input({ type: 'key', key: 'p', shift: false, alt: false, mod: false, repeat: false }),
    ).toBe(false);
  });
});

describe('the code of a Plugin', () => {
  it('sees the Commands it uses of other Plugins as optional, because the app may leave them out', () => {
    const plugin: Plugin<AnyItem, RazorCommands, Pick<SelectionCommands, 'select'>> = {
      name: 'razor',
      commands: {
        cut: {
          run({ timeline: own }) {
            expectTypeOf(own.commands.select).toEqualTypeOf<
              ((args: { ids: readonly string[] }) => boolean) | undefined
            >();
            return own.commands.select?.({ ids: [] }) ?? false;
          },
        },
      },
    };
    const timeline = createTimeline({ plugins: [plugin] });

    expect(timeline.commands.cut({ at: 0 })).toBe(false);
  });
});
