import {
  type CommandsOf,
  createTimeline,
  createView,
  type Item,
  type TimelineInstance,
  type View,
} from '@timelined/core';
import { createViewDom, type ViewDom } from '@timelined/dom';
import { type EditorPreset, editorPreset } from '@timelined/presets';

export interface Fixture {
  timeline: TimelineInstance<Item, CommandsOf<EditorPreset>>;
  view: View;
  dom: ViewDom;
  root: HTMLElement;
  /** Outside the lane, as an app's own control would be. */
  button: HTMLElement;
  lane: HTMLElement;
  /** Inside the lane, around the Items. */
  content: HTMLElement;
  a: HTMLElement;
  b: HTMLElement;
}

function box(part: string, style: string): HTMLElement {
  const element = document.createElement('div');
  element.dataset.timelined = part;
  element.style.cssText = style;
  return element;
}

/** A root with a button and, below it, a lane of 400 by 100 px whose content element holds two Item elements. Nothing is registered. */
export function mount(): Fixture {
  const timeline = createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 1000 },
      { id: 'b', start: 2000, duration: 1000 },
    ],
    plugins: editorPreset(),
  });
  const view = createView(timeline);
  const dom = createViewDom(view);
  const root = box('root', 'width: 400px');
  const button = document.createElement('button');
  button.textContent = 'Mute';
  const lane = box('track-lane', 'position: relative; width: 400px; height: 100px');
  const a = box('item', 'position: absolute; left: 0; height: 20px');
  const b = box('item', 'position: absolute; left: 0; height: 20px');
  const content = box('track-lane-content', 'position: absolute; inset: 0');
  content.append(a, b);
  lane.append(content);
  root.append(button, lane);
  document.body.replaceChildren(root);
  return { timeline, view, dom, root, button, lane, content, a, b };
}

/**
 * The fixture with the root, the lane, its content element and both Items registered. `unregister` runs the cleanups,
 * for a test that leaves something running, such as a drag.
 */
export function mountRegistered(): Fixture & { unregister: () => void } {
  const fixture = mount();
  const cleanups = [
    fixture.dom.item('a', fixture.a),
    fixture.dom.item('b', fixture.b),
    fixture.dom.trackLane(undefined, fixture.lane),
    fixture.dom.content(fixture.content),
    fixture.dom.root(fixture.root),
  ];
  const unregister = (): void => {
    for (const cleanup of cleanups.reverse()) {
      cleanup();
    }
  };
  return { ...fixture, unregister };
}
