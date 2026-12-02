import { type AnyItem, createTimeline } from '@timelined/core';
import { type EditorPreset, editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';

function setup(selected: readonly string[]) {
  return createTimeline<AnyItem, EditorPreset>({
    plugins: editorPreset(),
    defaultTracks: [{ id: 't1' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 0, duration: 100 },
      { id: 'fixed', trackId: 't1', start: 200, duration: 100, options: { removable: false } },
    ],
    defaultSelection: { kind: 'item', ids: selected },
  });
}

describe('the remove Command', () => {
  it('removes the selected Items and takes the key', () => {
    const timeline = setup(['a']);

    expect(timeline.commands.remove()).toBe(true);
    expect(timeline.getItem('a')).toBeUndefined();
  });

  it('does not take the key without a Selection, so it goes to the page', () => {
    expect(setup([]).commands.remove()).toBe(false);
  });

  it('does not take the key when no selected Item can be removed', () => {
    expect(setup(['fixed']).commands.remove()).toBe(false);
  });
});
