import { applyListOption, createTimeline, type Item, type Plugin } from '@timelined/core';
import { describe, expect, it } from 'vitest';

interface Marker {
  key: string;
  time: number;
}

// A list of a package on top of the core, as `@timelined/presets` adds `constraints` and `snapSources`.
declare module '@timelined/core' {
  interface PluginLists<_TItem extends Item = Item> {
    markers: Marker;
  }
}

const intro: Marker = { key: 'intro', time: 0 };
const outro: Marker = { key: 'outro', time: 100 };

describe('the lists of the Plugins', () => {
  it('are merged by key: an entry with the key of an earlier one replaces it in place', () => {
    const first: Plugin = { name: 'first', lists: { markers: [intro, outro] } };
    const second: Plugin = { name: 'second', lists: { markers: [{ key: 'intro', time: 5 }] } };

    const timeline = createTimeline({ plugins: [first, second] });

    expect(timeline.state.config.get().lists.markers).toEqual([{ key: 'intro', time: 5 }, outro]);
  });

  it('are replaced by a list of the same name in the options', () => {
    const timeline = createTimeline({
      plugins: [{ name: 'first', lists: { markers: [intro] } }],
      lists: { markers: [outro] },
    });

    expect(timeline.state.config.get().lists.markers).toEqual([outro]);
  });

  it('go to a function of the same name in the options, which returns the list to use', () => {
    const timeline = createTimeline({
      plugins: [{ name: 'first', lists: { markers: [intro] } }],
      lists: { markers: defaults => [...defaults, outro] },
    });

    expect(timeline.state.config.get().lists.markers).toEqual([intro, outro]);
  });

  it('keep the config for a new lists option that holds the same lists, as a render passes it', () => {
    const markers = [intro];
    const timeline = createTimeline({ lists: { markers } });
    const before = timeline.state.config.get();

    timeline.setOptions({ lists: { markers } });

    expect(timeline.state.config.get()).toBe(before);
  });

  it('change the config for a lists option with another list', () => {
    const timeline = createTimeline({ lists: { markers: [intro] } });

    timeline.setOptions({ lists: { markers: [outro] } });

    expect(timeline.state.config.get().lists.markers).toEqual([outro]);
  });

  it('take a list named like a member of every object, such as toString, also when a Plugin before gives none', () => {
    // The cast: a package could name a list so, which the test does not declare for every other test of the core.
    const named = { name: 'named', lists: { toString: [intro] } } as unknown as Plugin;

    const timeline = createTimeline({ plugins: [{ name: 'first' }, named] });

    expect((timeline.state.config.get().lists as Record<string, unknown>).toString).toEqual([intro]);
  });

  it('have no list that nothing gives', () => {
    expect(createTimeline().state.config.get().lists.markers).toBeUndefined();
  });

  it('throw for an entry without a key, which cannot be merged', () => {
    const broken = { name: 'broken', lists: { markers: [{ time: 0 } as Marker] } };

    expect(() => createTimeline({ plugins: [broken] }).state.config.get()).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }),
    );
  });
});

describe('applyListOption', () => {
  it('gives the list it is given, the defaults without one, or what a function makes of the defaults', () => {
    expect([
      applyListOption([outro], [intro]),
      applyListOption(undefined, [intro]),
      applyListOption(defaults => [...defaults, outro], [intro]),
    ]).toEqual([[outro], [intro], [intro, outro]]);
  });
});
