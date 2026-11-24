import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { mount } from './fixtures/mount';

describe('registering an Item element', () => {
  it('replaces the element that was registered for the same id', () => {
    const { timeline, dom, root, a, b } = mount();
    dom.root(root);
    dom.item('a', a);

    dom.item('a', b);
    timeline.commands.select({ ids: ['a'] });

    expect(a.hasAttribute('data-selected')).toBe(false);
    expect(b.hasAttribute('data-selected')).toBe(true);
  });

  it('makes the cleanup of the replaced element do nothing', async () => {
    const { timeline, dom, root, lane, a, b } = mount();
    dom.root(root);
    dom.trackLane(undefined, lane);
    const cleanupOfReplaced = dom.item('a', a);
    dom.item('a', b);

    cleanupOfReplaced();
    await userEvent.click(b);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
    expect(b.hasAttribute('data-selected')).toBe(true);
  });

  it('twice keeps the element registered after the first cleanup ran', () => {
    const { timeline, dom, root, a } = mount();
    dom.root(root);
    const firstCleanup = dom.item('a', a);
    dom.item('a', a);

    firstCleanup();
    timeline.commands.select({ ids: ['a'] });

    expect(a.hasAttribute('data-selected')).toBe(true);
  });

  it('again writes an attribute that something else removed', () => {
    const { timeline, dom, root, a } = mount();
    dom.root(root);
    dom.item('a', a);
    timeline.commands.select({ ids: ['a'] });
    a.removeAttribute('data-selected');

    dom.item('a', a);

    expect(a.hasAttribute('data-selected')).toBe(true);
  });
});
