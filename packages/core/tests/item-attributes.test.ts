import { createTimeline, type Plugin } from '@timelined/core';
import { describe, expect, it } from 'vitest';

describe('getItemAttributes', () => {
  it('gives the attributes of every Plugin, those of a later Plugin over an earlier one', () => {
    const first: Plugin = { name: 'first', itemAttributes: () => ({ 'data-kind': 'clip', 'data-locked': '' }) };
    const second: Plugin = { name: 'second', itemAttributes: () => ({ 'data-kind': 'title' }) };
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 100 }], plugins: [first, second] });

    expect(timeline.getItemAttributes('a')).toEqual({ 'data-kind': 'title', 'data-locked': '' });
  });

  it('leaves out an attribute whose value is undefined, also over an earlier Plugin that gives it', () => {
    const first: Plugin = { name: 'first', itemAttributes: () => ({ 'data-kind': 'clip' }) };
    const second: Plugin = { name: 'second', itemAttributes: () => ({ 'data-kind': undefined }) };
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 100 }], plugins: [first, second] });

    expect(timeline.getItemAttributes('a')).toEqual({});
  });

  it('asks each Plugin with the Item and the Timeline', () => {
    const calls: unknown[] = [];
    const plugin: Plugin = {
      name: 'spy',
      itemAttributes: (item, given) => {
        calls.push([item.id, given.getItem(item.id) === item]);
        return {};
      },
    };
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 100 }], plugins: [plugin] });

    timeline.getItemAttributes('a');

    expect(calls).toEqual([['a', true]]);
  });

  it('throws for an Item that does not exist', () => {
    expect(() => createTimeline().getItemAttributes('missing')).toThrow(
      expect.objectContaining({ code: 'unknown-item' }),
    );
  });
});
