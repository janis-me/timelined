import { createTimeline, createView } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';

/** Dispatches a keydown event of the space bar on the element and returns it. */
function space(element: Element): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  return event;
}

function append<TName extends keyof HTMLElementTagNameMap>(parent: Element, name: TName): HTMLElementTagNameMap[TName] {
  const element = document.createElement(name);
  parent.append(element);
  return element;
}

function press(element: Element): void {
  element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
}

describe('without a key target', () => {
  it('a key pressed outside the root does nothing while the Timeline was not used', () => {
    const { timeline } = mountRegistered();

    space(document.body);

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('a key pressed outside the root runs its Command after a press inside the root', () => {
    const { timeline, lane } = mountRegistered();
    press(lane);

    const event = space(document.body);

    expect([timeline.state.playing.get(), event.defaultPrevented]).toEqual([true, true]);
  });

  it('a key pressed outside the root runs its Command after the focus of the browser came into the root', () => {
    const { timeline, a } = mountRegistered();
    a.focus();

    space(document.body);

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('a key pressed on a focusable element around the root runs its Command after a press inside the root focused it', () => {
    const { timeline, root, lane } = mountRegistered();
    // A press on a part of the root that takes no focus gives it to the closest ancestor that does, as a tab panel.
    const panel = document.createElement('div');
    panel.tabIndex = 0;
    root.replaceWith(panel);
    panel.append(root);
    press(lane);

    panel.focus();
    space(panel);

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('a key pressed on a focusable element around the root does nothing after the focus went there from an Item', () => {
    const { timeline, root, a } = mountRegistered();
    const panel = document.createElement('div');
    panel.tabIndex = 0;
    root.replaceWith(panel);
    panel.append(root);
    a.focus();

    // As Shift+Tab out of the Timeline does.
    panel.focus();
    space(panel);

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('a key pressed on a focusable element around the root does nothing after the focus went there from an Item that a click found focused', () => {
    const { timeline, root, a } = mountRegistered();
    const panel = document.createElement('div');
    panel.tabIndex = 0;
    root.replaceWith(panel);
    panel.append(root);
    a.focus();
    // A click on the Item that has the focus: no focus moves, so no focusin ends the press.
    press(a);
    a.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));

    // As Shift+Tab out of the Timeline does.
    panel.focus();
    space(panel);

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('a key pressed on a focusable element around the root does nothing after a press on that element', () => {
    const { timeline, root, lane } = mountRegistered();
    const panel = document.createElement('div');
    panel.tabIndex = 0;
    root.replaceWith(panel);
    panel.append(root);
    press(lane);

    press(panel);
    space(panel);

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('a key pressed on a focusable element around the root does nothing when the focus went there first', () => {
    const { timeline, root } = mountRegistered();
    const panel = document.createElement('div');
    panel.tabIndex = 0;
    root.replaceWith(panel);
    panel.append(root);

    panel.focus();
    space(panel);

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('a key pressed outside the root does nothing after a press outside the root', () => {
    const { timeline, lane } = mountRegistered();
    press(lane);
    press(document.body);

    const event = space(document.body);

    expect([timeline.state.playing.get(), event.defaultPrevented]).toEqual([false, false]);
  });

  it('a key pressed outside the root does nothing after the focus of the browser went to an element outside it', () => {
    const { timeline, lane } = mountRegistered();
    press(lane);
    const input = append(document.body, 'button');

    input.focus();
    space(document.body);

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('a key typed into an input outside the root is left to the input after a press inside the root', () => {
    const { timeline, lane } = mountRegistered();
    const input = append(document.body, 'input');
    press(lane);

    const event = space(input);

    expect([timeline.state.playing.get(), event.defaultPrevented]).toEqual([false, false]);
  });

  it('a key does nothing after the cleanup of the root', () => {
    const { timeline, dom, root, lane } = mountRegistered();
    const cleanup = dom.root(root);
    press(lane);

    cleanup();
    space(document.body);

    expect(timeline.state.playing.get()).toBe(false);
  });
});

describe('with the document as the key target', () => {
  it('a key pressed anywhere in the page runs the Command of its Binding', () => {
    const { timeline, dom } = mountRegistered();
    dom.keys(document);

    const event = space(document.body);

    expect([timeline.state.playing.get(), event.defaultPrevented]).toEqual([true, true]);
  });

  it('a key pressed on an Item element runs its Command once', () => {
    const { timeline, dom, a } = mountRegistered();
    dom.keys(document);

    space(a);

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('a key typed into an input is left to the input', () => {
    const { timeline, dom } = mountRegistered();
    dom.keys(document);

    const event = space(append(document.body, 'input'));

    expect([timeline.state.playing.get(), event.defaultPrevented]).toEqual([false, false]);
  });

  it('a key pressed on a button is left to the button', () => {
    const { timeline, dom, button } = mountRegistered();
    dom.keys(document);

    space(button);

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('a key that another listener cancelled is left alone', () => {
    const { timeline, dom } = mountRegistered();
    dom.keys(document);
    const dialog = append(document.body, 'div');
    dialog.addEventListener('keydown', event => event.preventDefault());

    space(dialog);

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('a key that a listener inside the root cancelled still runs its Command', () => {
    const { timeline, dom, lane, a } = mountRegistered();
    dom.keys(document);
    lane.addEventListener('keydown', event => event.preventDefault());

    space(a);

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('works when the key target registers before the root', () => {
    const { timeline, dom, root, lane, a } = mount();
    dom.keys(document);
    dom.item('a', a);
    dom.trackLane(undefined, lane);
    dom.root(root);

    space(document.body);

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('a key pressed outside the root does nothing again after the cleanup of the key target', () => {
    const { timeline, dom } = mountRegistered();
    const cleanup = dom.keys(document);

    cleanup();
    space(document.body);

    expect(timeline.state.playing.get()).toBe(false);
  });

  it('a key pressed outside the root still runs its Command after the cleanup of a key target that the document replaced', () => {
    const { timeline, dom } = mountRegistered();
    const replaced = dom.keys(append(document.body, 'div'));
    dom.keys(document);

    replaced();
    space(document.body);

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('a key pressed on an Item element still runs its Command after the cleanup of the key target', () => {
    const { timeline, dom, a } = mountRegistered();
    const cleanup = dom.keys(document);

    cleanup();
    space(a);

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('a key does nothing after the cleanup of the root', () => {
    const { timeline, dom, root } = mountRegistered();
    dom.keys(document);
    const cleanup = dom.root(root);

    cleanup();
    space(document.body);

    expect(timeline.state.playing.get()).toBe(false);
  });
});

describe('with an element around the root as the key target', () => {
  function mountInShell() {
    const fixture = mountRegistered();
    const shell = append(document.body, 'div');
    const sidebar = append(shell, 'div');
    shell.append(fixture.root);
    fixture.dom.keys(shell);
    return { ...fixture, sidebar };
  }

  it('a key pressed inside the element runs the Command of its Binding', () => {
    const { timeline, sidebar } = mountInShell();

    space(sidebar);

    expect(timeline.state.playing.get()).toBe(true);
  });

  it('a key pressed outside the element does nothing', () => {
    const { timeline } = mountInShell();

    space(document.body);

    expect(timeline.state.playing.get()).toBe(false);
  });
});

describe('two Timelines with the document as the key target', () => {
  function mountOne() {
    const timeline = createTimeline({ plugins: editorPreset(), defaultItems: [{ id: 'a', start: 0, duration: 1000 }] });
    const dom = createViewDom(createView(timeline));
    const root = append(document.body, 'div');
    const lane = append(root, 'div');
    const item = append(lane, 'div');
    dom.trackLane(undefined, lane);
    dom.item('a', item);
    dom.root(root);
    dom.keys(document);
    return { timeline, root, item };
  }
  function mountTwo() {
    document.body.replaceChildren();
    return [mountOne(), mountOne()] as const;
  }
  const playing = (mounted: ReturnType<typeof mountTwo>) => mounted.map(({ timeline }) => timeline.state.playing.get());

  it('send a key pressed outside both to the one that was used last', () => {
    const both = mountTwo();
    press(both[1].root);
    press(document.body);

    space(document.body);

    expect(playing(both)).toEqual([false, true]);
  });

  it('send a key pressed outside both to the first one while none was used', () => {
    const both = mountTwo();

    space(document.body);

    expect(playing(both)).toEqual([true, false]);
  });

  it('send a key pressed inside one of them to that one', () => {
    const both = mountTwo();
    press(both[0].root);

    space(both[1].item);

    expect(playing(both)).toEqual([false, true]);
  });
});

describe('two Timelines with different key targets', () => {
  function mountOne(target: 'shell' | 'document' | null) {
    const timeline = createTimeline({ plugins: editorPreset(), defaultItems: [{ id: 'a', start: 0, duration: 1000 }] });
    const dom = createViewDom(createView(timeline));
    const shell = append(document.body, 'div');
    const sidebar = append(shell, 'div');
    const root = append(shell, 'div');
    const lane = append(root, 'div');
    dom.trackLane(undefined, lane);
    dom.item('a', append(lane, 'div'));
    dom.root(root);
    if (target) {
      dom.keys(target === 'shell' ? shell : document);
    }
    return { timeline, root, sidebar };
  }

  it('send a key in the key target of one to that one, though the other was used last', () => {
    document.body.replaceChildren();
    const first = mountOne('shell');
    const second = mountOne('shell');
    press(first.root);

    space(second.sidebar);

    expect([first.timeline.state.playing.get(), second.timeline.state.playing.get()]).toEqual([false, true]);
  });

  it('send a key outside both to the one with the document as key target, after one without a key target', () => {
    document.body.replaceChildren();
    const first = mountOne(null);
    const second = mountOne('document');

    space(document.body);

    expect([first.timeline.state.playing.get(), second.timeline.state.playing.get()]).toEqual([false, true]);
  });
});
