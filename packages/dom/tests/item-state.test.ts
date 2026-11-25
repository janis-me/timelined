import { describe, expect, it } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';

describe('the element of an Item', () => {
  it('has data-selected and aria-selected="true" while the Item is selected', () => {
    const { timeline, a } = mountRegistered();

    timeline.commands.select({ ids: ['a'] });

    expect(a.hasAttribute('data-selected')).toBe(true);
    expect(a.getAttribute('aria-selected')).toBe('true');
  });

  it('has no data-selected and aria-selected="false" while the Item is not selected', () => {
    const { timeline, a, b } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });

    timeline.commands.select({ ids: ['b'] });

    expect(a.hasAttribute('data-selected')).toBe(false);
    expect(a.getAttribute('aria-selected')).toBe('false');
    expect(b.hasAttribute('data-selected')).toBe(true);
  });

  it('has no aria-selected while the options of the Item do not let it be selected', () => {
    const { timeline, a } = mountRegistered();

    timeline.transact(tx => tx.updateItem('a', { options: { selectable: false } }));

    expect(a.hasAttribute('aria-selected')).toBe(false);
  });

  it('has no aria-selected once the options of the Timeline stop Items from being selected', () => {
    const { timeline, a } = mountRegistered();

    timeline.setOptions({ itemOptions: { selectable: false } });

    expect(a.hasAttribute('aria-selected')).toBe(false);
  });

  it('is written when it registers while the root is active', () => {
    const { timeline, dom, root, a } = mount();
    dom.root(root);
    timeline.commands.select({ ids: ['a'] });

    dom.item('a', a);

    expect(a.hasAttribute('data-selected')).toBe(true);
    expect(a.getAttribute('aria-selected')).toBe('true');
  });

  it('is not written before the root registers, and is written when it does', () => {
    const { timeline, dom, root, a } = mount();
    timeline.commands.select({ ids: ['a'] });

    dom.item('a', a);
    expect(a.hasAttribute('aria-selected')).toBe(false);

    dom.root(root);
    expect(a.getAttribute('aria-selected')).toBe('true');
  });

  it('is not written after the cleanup of the root ran', () => {
    const { timeline, dom, root, a } = mountRegistered();
    const stop = dom.root(root);

    stop();
    timeline.commands.select({ ids: ['a'] });

    expect(a.hasAttribute('data-selected')).toBe(false);
  });
});
