import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { mountRegistered } from './fixtures/mount';

describe('a native click', () => {
  it('on an Item element selects the Item', async () => {
    const { timeline, b } = mountRegistered();

    await userEvent.click(b);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['b'] });
  });

  it('on a child of an Item element selects the Item', async () => {
    const { timeline, a } = mountRegistered();
    const label = document.createElement('span');
    label.textContent = 'Intro';
    a.append(label);

    await userEvent.click(label);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });

  it('on the root outside every Item clears the Selection', async () => {
    const { timeline, root } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });

    await userEvent.click(root, { position: { x: 300, y: 50 } });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });

  it('without pointer events, as assistive technology sends it, selects the Item', () => {
    const { timeline, a } = mountRegistered();

    a.click();

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });

  it('on an element that is not registered as an Item counts as the empty area', async () => {
    const { timeline, dom, a, b } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });
    const unregister = dom.item('b', b);
    unregister();

    await userEvent.click(b);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
    expect(a.hasAttribute('data-selected')).toBe(false);
  });
});

describe('a press that moves before it is released', () => {
  it('by more than 4 px is not a click', async () => {
    const { timeline, root } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });

    await userEvent.dragAndDrop(root, root, {
      sourcePosition: { x: 200, y: 50 },
      targetPosition: { x: 205, y: 50 },
    });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });

  it('by 4 px is still a click', async () => {
    const { timeline, root } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });

    await userEvent.dragAndDrop(root, root, {
      sourcePosition: { x: 200, y: 50 },
      targetPosition: { x: 204, y: 50 },
    });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });
});

describe('the cleanup of the root', () => {
  it('stops the handling of input', async () => {
    const { timeline, dom, root, a } = mountRegistered();
    const stop = dom.root(root);

    stop();
    await userEvent.click(a);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });

  it('allows the root to register again', async () => {
    const { timeline, dom, root, a } = mountRegistered();
    const stop = dom.root(root);
    stop();

    dom.root(root);
    await userEvent.click(a);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });
});
