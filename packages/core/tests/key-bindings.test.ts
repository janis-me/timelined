import { createTimeline, createView, type Item, type Plugin } from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

const noMods = { shift: false, alt: false, mod: false, repeat: false };

describe('a Binding of a digit', () => {
  it('runs for the place of that digit on a layout where it types a letter that is not ASCII, as é on a French one', () => {
    const run = vi.fn();
    const plugin: Plugin<Item, { second: undefined }> = {
      name: 'tracks',
      commands: { second: { run } },
      bindings: [{ key: '2', command: 'second' }],
    };
    const view = createView(createTimeline({ plugins: [plugin] }));

    expect([view.input({ type: 'key', key: 'é', code: 'Digit2', ...noMods }), run.mock.calls.length]).toEqual([
      true,
      1,
    ]);
  });
});
