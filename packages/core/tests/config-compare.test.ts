import { type AnyItem, createTimeline, type Plugin } from '@timelined/core';
import { describe, expect, it } from 'vitest';

const plugin: Plugin<AnyItem, { own: undefined }> = { name: 'own', commands: { own: { run: () => undefined } } };
const binding = { key: 'x', command: 'own' } as const;

/** A Timeline with each option of its config set once, as the first render of a component passes them. */
function setup() {
  const timeline = createTimeline({ plugins: [plugin], bindings: [binding], itemOptions: { locked: true } });
  return { timeline, before: timeline.state.config.get() };
}

declare module '@timelined/core' {
  interface ItemOptions {
    locked: boolean;
  }
}

describe('the config of a Timeline', () => {
  it('stays the same for new arrays and objects with the same entries, as the next render passes them', () => {
    const { timeline, before } = setup();

    timeline.setOptions({ plugins: [plugin], bindings: [binding], itemOptions: { locked: true } });

    expect(timeline.state.config.get()).toBe(before);
  });

  it('changes for an option with another value', () => {
    const { timeline } = setup();

    timeline.setOptions({ itemOptions: { locked: false } });

    expect(timeline.state.config.get().itemOptions).toEqual({ locked: false });
  });

  it('changes for a list with another entry', () => {
    const { timeline } = setup();

    timeline.setOptions({ bindings: [binding, { key: 'y', command: 'own' } as const] });

    expect(timeline.state.config.get().bindings.map(entry => entry.key)).toEqual(['x', 'y']);
  });
});
