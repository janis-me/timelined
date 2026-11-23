import '@timelined/dom/base.css';
import { createTimeline, createView } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { describe, expect, it } from 'vitest';

function part(name: string): HTMLElement {
  const element = document.createElement('div');
  element.dataset.timelined = name;
  return element;
}

describe('with base.css', () => {
  it('a Point is centered on its time', () => {
    const view = createView(createTimeline({ defaultItems: [{ id: 'marker', start: 2000 }] }));
    const dom = createViewDom(view);
    const root = part('root');
    const lane = part('lane');
    const item = part('item');
    item.dataset.point = '';
    item.style.width = '20px';
    lane.style.cssText = 'width: 500px; height: 40px';
    lane.append(item);
    root.append(lane);
    document.body.replaceChildren(root);

    dom.item('marker', item);
    dom.root(root);

    const itemBox = item.getBoundingClientRect();
    expect(itemBox.left - lane.getBoundingClientRect().left).toBe(190);
    expect(itemBox.width).toBe(20);
  });

  it('an Item is on screen where its geometry says, measured from the left edge of its lane', () => {
    const view = createView(createTimeline({ defaultItems: [{ id: 'a', start: 2000, duration: 1000 }] }));
    const dom = createViewDom(view);
    const root = part('root');
    const lane = part('lane');
    const item = part('item');
    lane.style.cssText = 'margin-left: 30px; width: 500px; height: 40px';
    lane.append(item);
    root.append(lane);
    document.body.replaceChildren(root);

    dom.item('a', item);
    dom.lane(undefined, lane);
    dom.root(root);

    const laneBox = lane.getBoundingClientRect();
    const itemBox = item.getBoundingClientRect();
    expect(itemBox.left - laneBox.left).toBe(200);
    expect(itemBox.width).toBe(100);
    expect(itemBox.height).toBe(40);
  });
});
