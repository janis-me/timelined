import { createTimeline, createView } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';

describe('the Item element of the Item with the Focus', () => {
  it('is marked with data-focused', () => {
    const { timeline, b } = mountRegistered();

    timeline.commands.focus({ id: 'b' });

    expect(b.hasAttribute('data-focused')).toBe(true);
  });

  it('is the one Item element that the Tab key stops at', () => {
    const { timeline, a, b } = mountRegistered();

    timeline.commands.focus({ id: 'b' });

    expect([a.tabIndex, b.tabIndex]).toEqual([-1, 0]);
  });

  it('gets the focus of the browser when that is on another element inside the root', () => {
    const { timeline, a, b } = mountRegistered();
    a.focus();

    timeline.commands.focus({ id: 'b' });

    expect(document.activeElement).toBe(b);
  });

  it('does not take the focus of the browser from an element outside the root', () => {
    const { timeline } = mountRegistered();
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();

    timeline.commands.focus({ id: 'b' });

    expect(document.activeElement).toBe(input);
  });

  it('gets the focus of the browser when it registers while that is inside the root', () => {
    const { timeline, dom, lane, a } = mountRegistered();
    timeline.transact(tx => tx.addItem({ id: 'c', start: 3000, duration: 500 }));
    a.focus();
    timeline.commands.focus({ id: 'c' });
    const c = document.createElement('div');
    lane.append(c);

    dom.item('c', c);

    expect(document.activeElement).toBe(c);
  });

  it('gets the focus of the browser back when another element replaces it while it had it', () => {
    const { dom, lane, a } = mountRegistered();
    a.focus();
    const unregister = dom.item('a', a);
    const next = document.createElement('div');

    unregister();
    a.remove();
    lane.append(next);
    dom.item('a', next);

    expect(document.activeElement).toBe(next);
  });

  it('does not get the focus of the browser back when that went on to an element outside the root', () => {
    const { dom, lane, a } = mountRegistered();
    a.focus();
    const unregister = dom.item('a', a);
    const next = document.createElement('div');
    const input = document.createElement('input');
    document.body.append(input);

    unregister();
    a.remove();
    input.focus();
    lane.append(next);
    dom.item('a', next);

    expect(document.activeElement).toBe(input);
  });
});

describe('an Item element without the Focus', () => {
  it('is no longer marked with data-focused after the Focus moved on', () => {
    const { timeline, a } = mountRegistered();
    timeline.commands.focus({ id: 'a' });

    timeline.commands.focus({ id: 'b' });

    expect(a.hasAttribute('data-focused')).toBe(false);
  });
});

describe('the Item elements while nothing has the Focus', () => {
  it('have the first registered one as the stop of the Tab key', () => {
    const { a, b } = mountRegistered();

    expect([a.tabIndex, b.tabIndex]).toEqual([0, -1]);
  });

  it('have the first registered one as the stop of the Tab key again after the Focus was cleared', () => {
    const { timeline, a, b } = mountRegistered();
    timeline.commands.focus({ id: 'b' });

    timeline.setFocus(null);

    expect([a.tabIndex, b.tabIndex]).toEqual([0, -1]);
  });
});

describe('the focus of the browser arriving on an Item element', () => {
  it('moves the Focus to that Item', () => {
    const { timeline, b } = mountRegistered();

    b.focus();

    expect(timeline.state.focus.get()).toEqual({ kind: 'item', id: 'b' });
  });

  it('leaves the Selection as it is', () => {
    const { timeline, b } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });

    b.focus();

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });

  it('changes nothing after the cleanup of the root ran', () => {
    const { timeline, dom, root, b } = mount();
    dom.item('b', b);
    const stop = dom.root(root);

    stop();
    b.focus();

    expect(timeline.state.focus.get()).toBeNull();
  });

  it('moves no Focus on a Timeline without the focus Plugin', () => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 1000 }] });
    const dom = createViewDom(createView(timeline));
    const root = document.createElement('div');
    const lane = document.createElement('div');
    const a = document.createElement('div');
    lane.append(a);
    root.append(lane);
    document.body.replaceChildren(root);
    dom.trackLane(undefined, lane);
    dom.item('a', a);
    onTestFinished(dom.root(root));

    a.focus();

    expect([document.activeElement === a, timeline.state.focus.get()]).toEqual([true, null]);
  });
});

describe('the focus of the browser on a control inside an Item element', () => {
  it('stays on the control when the Focus moves to that Item', () => {
    const { b } = mountRegistered();
    const input = document.createElement('input');
    b.append(input);

    input.focus();

    expect(document.activeElement).toBe(input);
  });
});

describe('the focus of the browser arriving on the element of an Item that is gone', () => {
  it('changes nothing: the element is still on the page for a moment', () => {
    const { timeline, b } = mountRegistered();
    timeline.transact(tx => tx.removeItem('b'));

    b.focus();

    expect(timeline.state.focus.get()).toBeNull();
  });
});

describe('an Item element that unregisters while nothing has the Focus', () => {
  it('leaves the next one as the stop of the Tab key', () => {
    const fixture = mount();
    const unregister = fixture.dom.item('a', fixture.a);
    fixture.dom.item('b', fixture.b);
    fixture.dom.root(fixture.root);

    unregister();

    expect(fixture.b.tabIndex).toBe(0);
  });
});

describe('an Item element that registers again after it unregistered', () => {
  it('comes after the others, so the Item that was next stays the stop of the Tab key', () => {
    const fixture = mount();
    const unregister = fixture.dom.item('a', fixture.a);
    fixture.dom.item('b', fixture.b);
    fixture.dom.root(fixture.root);
    unregister();

    fixture.dom.item('a', fixture.a);

    expect([fixture.a.tabIndex, fixture.b.tabIndex]).toEqual([-1, 0]);
  });
});

describe('the stop of the Tab key while nothing has the Focus', () => {
  // Each lookup would leave an iterator of the Items open, and Firefox walks every open one on each delete from them.
  it('is found without going through the Items again for each Item element that is written', () => {
    const { timeline } = mountRegistered();
    const entries = vi.spyOn(Map.prototype, 'entries');
    onTestFinished(() => entries.mockRestore());

    timeline.commands.select({ ids: ['a', 'b'] });
    timeline.commands.select({ ids: [] });

    expect(entries).not.toHaveBeenCalled();
  });
});

describe('an Item element that unregisters while it has the focus of the browser', () => {
  // What an adapter does when the Focus moves between two Items that are outside the window:
  // the element of the first one goes away before the second one has an element.
  it('hands the focus of the browser to the Item that gets the Focus next, once that has an element', () => {
    const fixture = mount();
    const { timeline, dom, a, b } = fixture;
    const unregister = dom.item('a', a);
    dom.root(fixture.root);
    a.focus();

    timeline.commands.focus({ id: 'b' });
    unregister();
    a.remove();
    dom.item('b', b);

    expect(document.activeElement).toBe(b);
  });

  it('does not hand it on when the focus of the browser went outside the root since', () => {
    const fixture = mount();
    const { timeline, dom, a, b } = fixture;
    const outside = document.createElement('button');
    document.body.append(outside);
    const unregister = dom.item('a', a);
    dom.root(fixture.root);
    a.focus();

    unregister();
    a.remove();
    outside.focus();
    timeline.commands.focus({ id: 'b' });
    dom.item('b', b);

    expect(document.activeElement).toBe(outside);
  });

  it('does not hand it on after a press outside the root, on something that takes no focus', () => {
    const fixture = mount();
    const { timeline, dom, a, b } = fixture;
    const unregister = dom.item('a', a);
    dom.root(fixture.root);
    a.focus();

    unregister();
    a.remove();
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    timeline.commands.focus({ id: 'b' });
    dom.item('b', b);

    expect(document.activeElement).toBe(document.body);
  });
});
