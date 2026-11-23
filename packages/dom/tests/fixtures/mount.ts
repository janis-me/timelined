import { createTimeline, createView, type TimelineInstance } from '@timelined/core';
import { createViewDom, type ViewDom } from '@timelined/dom';

export interface Fixture {
  timeline: TimelineInstance;
  dom: ViewDom;
  root: HTMLElement;
  a: HTMLElement;
  b: HTMLElement;
}

function box(part: string, style: string): HTMLElement {
  const element = document.createElement('div');
  element.dataset.timelined = part;
  element.style.cssText = style;
  return element;
}

/** A root of 400 by 100 px with two Item elements at its left. Nothing is registered. */
export function mount(): Fixture {
  const timeline = createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 1000 },
      { id: 'b', start: 2000, duration: 1000 },
    ],
  });
  const dom = createViewDom(createView(timeline));
  const root = box('root', 'position: relative; width: 400px; height: 100px');
  const a = box('item', 'position: absolute; left: 0; width: 50px; height: 20px');
  const b = box('item', 'position: absolute; left: 100px; width: 50px; height: 20px');
  root.append(a, b);
  document.body.replaceChildren(root);
  return { timeline, dom, root, a, b };
}

/** The fixture with the root and both Items registered. */
export function mountRegistered(): Fixture {
  const fixture = mount();
  fixture.dom.item('a', fixture.a);
  fixture.dom.item('b', fixture.b);
  fixture.dom.root(fixture.root);
  return fixture;
}
