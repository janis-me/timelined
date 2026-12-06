import { type Clock, createTimeline, type Item, type Plugin } from '@timelined/core';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

describe('the setup of a Plugin', () => {
  it('is undone at once when it takes its own Plugin out of the Timeline', () => {
    const undo = vi.fn();
    const plugin: Plugin = {
      name: 'leaving',
      setup: own => {
        own.setOptions({ plugins: [] });
        return undo;
      },
    };
    const timeline = createTimeline({ plugins: [plugin] });

    timeline.mount();

    expect([undo.mock.calls.length, timeline.state.config.get().plugins]).toEqual([1, []]);
  });
});

describe('the setup of a Plugin and a mount from inside the last unmount', () => {
  it('is undone once for each time it ran', () => {
    let seconds = 0;
    const clock: Clock = {
      now: () => {
        seconds += 1;
        return seconds;
      },
      playing: false,
      play: () => undefined,
      pause: () => undefined,
      seek: () => undefined,
      subscribe: () => () => undefined,
    };
    const setup = vi.fn();
    const undo = vi.fn();
    const plugin: Plugin = {
      name: 'counted',
      setup: () => {
        setup();
        return undo;
      },
    };
    const timeline = createTimeline({ clock, plugins: [plugin] });
    const unmount = timeline.mount();
    const stop = timeline.state.time.subscribe(() => {
      stop();
      timeline.mount()();
    });

    unmount();

    expect([setup.mock.calls.length, undo.mock.calls.length]).toEqual([2, 2]);
  });
});

describe('the time of the state when the undo of a Plugin mounts the Timeline again', () => {
  it('still follows the playing Clock', () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    let seconds = 0;
    const clock: Clock = {
      now: () => seconds,
      playing: true,
      play: () => undefined,
      pause: () => undefined,
      seek: () => undefined,
      subscribe: () => () => undefined,
    };
    let unmountAgain: (() => void) | undefined;
    const plugin: Plugin = {
      name: 'remounting',
      setup: own => () => {
        unmountAgain ??= own.mount();
      },
    };
    const timeline = createTimeline({ clock, plugins: [plugin] });
    onTestFinished(() => unmountAgain?.());

    timeline.mount()();
    seconds = 2;
    vi.advanceTimersByTime(100);

    expect(timeline.state.time.get()).toBe(2000);
  });
});

describe('the remover of use', () => {
  it('does nothing when it is called again, and leaves the entry of another use of the same Plugin', () => {
    const run = vi.fn();
    const plugin: Plugin<Item, { hello: undefined }> = { name: 'hello', commands: { hello: { run } } };
    const timeline = createTimeline();
    const remove = timeline.use(plugin);
    timeline.use(plugin);

    remove();
    remove();

    expect(timeline.state.config.get().plugins.map(entry => entry.name)).toEqual(['hello']);
  });
});

describe('the commands of a Timeline', () => {
  it('have no own property for a Command that is not there', () => {
    const timeline = createTimeline();

    expect(Object.getOwnPropertyDescriptor(timeline.commands, 'missing')).toBeUndefined();
  });
});

describe('an error of a listener of the app', () => {
  it('goes to an unhandled rejection without onError, and the Transaction still commits', () => {
    const error = new Error('listener');
    // A spy, so the rejection is seen here and does not fail the test run as an unhandled one.
    const reject = vi.spyOn(Promise, 'reject').mockImplementation(() => new Promise(() => undefined));
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 100 }] });
    timeline.on('transaction', () => {
      throw error;
    });

    timeline.transact(tx => tx.updateItem('a', { start: 50 }));
    const rejected = reject.mock.calls.map(([reason]) => reason);
    reject.mockRestore();

    expect([rejected, timeline.getItem('a')?.start]).toEqual([[error], 50]);
  });
});
