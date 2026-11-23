import { createTimeline, createView, type TimelineInstance, type View } from '@timelined/core';
import { createViewDom, type ViewDom } from '@timelined/dom';

export interface Fixture {
  timeline: TimelineInstance;
  view: View;
  dom: ViewDom;
  root: HTMLElement;
  /** Outside the lane, as an app's own control would be. */
  button: HTMLElement;
  lane: HTMLElement;
  a: HTMLElement;
  b: HTMLElement;
}

function box(part: string, style: string): HTMLElement {
  const element = document.createElement('div');
  element.dataset.timelined = part;
  element.style.cssText = style;
  return element;
}

/** A root with a button and, below it, a lane of 400 by 100 px that holds two Item elements. Nothing is registered. */
export function mount(): Fixture {
  const timeline = createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 1000 },
      { id: 'b', start: 2000, duration: 1000 },
    ],
  });
  const view = createView(timeline);
  const dom = createViewDom(view);
  const root = box('root', 'width: 400px');
  const button = document.createElement('button');
  button.textContent = 'Mute';
  const lane = box('track-lane', 'position: relative; width: 400px; height: 100px');
  const a = box('item', 'position: absolute; left: 0; height: 20px');
  const b = box('item', 'position: absolute; left: 0; height: 20px');
  lane.append(a, b);
  root.append(button, lane);
  document.body.replaceChildren(root);
  return { timeline, view, dom, root, button, lane, a, b };
}

/** The fixture with the root, the lane and both Items registered. */
export function mountRegistered(): Fixture {
  const fixture = mount();
  fixture.dom.item('a', fixture.a);
  fixture.dom.item('b', fixture.b);
  fixture.dom.trackLane(fixture.lane);
  fixture.dom.root(fixture.root);
  return fixture;
}
