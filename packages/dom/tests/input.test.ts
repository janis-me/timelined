import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { mount, mountRegistered } from './fixtures/mount';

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

  it('on a lane outside every Item clears the Selection', async () => {
    const { timeline, lane } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });

    await userEvent.click(lane, { position: { x: 350, y: 50 } });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });

  it('on the content element of a lane clears the Selection', () => {
    const { timeline, content } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });

    content.click();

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

describe('a native click outside every registered lane', () => {
  it('on an element of the app inside the root changes nothing', async () => {
    const { timeline, button } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });

    await userEvent.click(button);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });

  it('on an Item element whose lane is not registered changes nothing', async () => {
    const { timeline, dom, root, a } = mount();
    dom.item('a', a);
    dom.root(root);

    await userEvent.click(a);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });

  it('changes nothing after the cleanup of the lane ran', async () => {
    const { timeline, dom, lane, a } = mountRegistered();
    const unregister = dom.trackLane(undefined, lane);

    unregister();
    await userEvent.click(a);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });
});

describe('a lane that registered twice', () => {
  it('stays registered after the first cleanup ran', async () => {
    const { timeline, dom, lane, a } = mountRegistered();
    const firstCleanup = dom.trackLane(undefined, lane);
    dom.trackLane(undefined, lane);

    firstCleanup();
    await userEvent.click(a);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });
});

describe('a press that moves before it is released on the same element', () => {
  it('is a click, as the browser defines it', async () => {
    const { timeline, lane } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });

    await userEvent.dragAndDrop(lane, lane, {
      sourcePosition: { x: 320, y: 50 },
      targetPosition: { x: 380, y: 50 },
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

  it('does nothing when another registration of the root replaced it', () => {
    const { timeline, dom, root, lane, a } = mount();
    dom.item('a', a);
    dom.trackLane(undefined, lane);
    const replaced = dom.root(root);
    dom.root(root);

    replaced();
    a.click();

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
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
