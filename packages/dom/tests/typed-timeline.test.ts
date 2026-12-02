import { createTimeline, createView } from '@timelined/core';
import { createViewDom, followTime } from '@timelined/dom';
import { editorPreset } from '@timelined/presets';
import { describe, expect, expectTypeOf, it } from 'vitest';

function editorTimeline() {
  return createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 1000 }], plugins: editorPreset() });
}

describe('a Timeline whose Commands come from its Plugins', () => {
  it('can be passed to followTime', () => {
    const timeline = editorTimeline();
    const element = document.createElement('span');

    expectTypeOf(followTime).toBeCallableWith(timeline, element);
    const stop = followTime(timeline, element);

    expect(element.textContent).toBe('0:00.000');
    stop();
  });

  it('can be passed to createView, whose View createViewDom takes', () => {
    const dom = createViewDom(createView(editorTimeline()));
    const root = document.createElement('div');
    const item = document.createElement('div');
    root.append(item);
    document.body.replaceChildren(root);

    const stopRoot = dom.root(root);
    const stopItem = dom.item('a', item);

    expect(item.getAttribute('tabindex')).toBe('0');
    stopItem();
    stopRoot();
  });
});
