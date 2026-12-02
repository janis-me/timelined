import { editorPreset } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';
import { showChange } from './fixtures/preview';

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

describe('the attributes that the Plugins give an Item', () => {
  it('are written to its element', () => {
    const { timeline, a } = mountRegistered();

    timeline.use({ name: 'kind', itemAttributes: item => ({ 'data-kind': item.id === 'a' ? 'title' : undefined }) });

    expect(a.dataset.kind).toBe('title');
  });

  it('go when the Plugin that gives them goes', () => {
    const { timeline, a } = mountRegistered();
    const remove = timeline.use({ name: 'kind', itemAttributes: () => ({ 'data-kind': 'title' }) });

    remove();

    expect(a.hasAttribute('data-kind')).toBe(false);
  });

  it('follow the options of the Track of the Item', () => {
    const { timeline, a } = mountRegistered();
    timeline.transact(tx => tx.addTrack({ id: 't' }));
    timeline.transact(tx => tx.updateItem('a', { trackId: 't' }));

    timeline.transact(tx => tx.updateTrack('t', { itemOptions: { resizable: 'none' } }));

    expect(a.hasAttribute('data-resizable')).toBe(false);
  });

  it('give no aria-selected without a selection Plugin, as nothing can select the Item', () => {
    const { timeline, a } = mountRegistered();

    timeline.setOptions({ plugins: editorPreset({ selection: false }) });

    expect(a.hasAttribute('aria-selected')).toBe(false);
  });
});

describe('data-removed on an Item', () => {
  it('is on an Item that the Preview removes, and goes with the Preview', () => {
    const { timeline, a } = mountRegistered();
    timeline.use({ name: 'remove-a', beforeCommit: tx => tx.getItem('a') && tx.removeItem('a') });
    timeline.commands.select({ ids: ['b'] });

    showChange(timeline, { kind: 'move', delta: 100, trackDelta: 0 });
    const during = a.hasAttribute('data-removed');
    timeline.setPreview(null);

    expect([during, a.hasAttribute('data-removed')]).toEqual([true, false]);
  });
});

describe('the writes of a change', () => {
  it('leave the element of an Item alone when only another Item on another Track changed', () => {
    const { timeline, dom, a, b } = mountRegistered();
    timeline.transact(tx => tx.updateItem('b', { trackId: 'other' }));
    dom.item('b', b);
    const reads = vi.spyOn(b, 'getAttribute');

    timeline.transact(tx => tx.updateItem('a', { start: 10 }));
    timeline.commands.select({ ids: ['a'] });

    expect([reads.mock.calls.length, a.hasAttribute('data-selected')]).toEqual([0, true]);
  });
});
