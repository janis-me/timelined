import { createTimeline, createView } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { splitItem } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';
import { showChange } from './fixtures/preview';

describe('the element of a Span', () => {
  it('gets its position as a transform and its width, from the geometry of the View', () => {
    // Item b starts at 2000 and lasts 1000, at 0.1 px per time unit.
    const { b } = mountRegistered();

    expect(b.style.transform).toBe('translateX(200px)');
    expect(b.style.width).toBe('100px');
  });

  it('gets them again when it registers again after something removed them', () => {
    const { dom, root, b } = mount();
    dom.root(root);
    dom.item('b', b);
    b.removeAttribute('style');

    dom.item('b', b);

    expect(b.style.transform).toBe('translateX(200px)');
    expect(b.style.width).toBe('100px');
  });
});

describe('the element of an Item that a Transaction changed', () => {
  it('moves to the new start', () => {
    const { timeline, b } = mountRegistered();

    timeline.transact(tx => tx.updateItem('b', { start: 3000 }));

    expect(b.style.transform).toBe('translateX(300px)');
  });

  it('gets the width of the new duration', () => {
    const { timeline, b } = mountRegistered();

    timeline.transact(tx => tx.updateItem('b', { duration: 500 }));

    expect(b.style.width).toBe('50px');
  });

  it('stays where it is after the cleanup of the root ran', () => {
    const { timeline, dom, root, b } = mountRegistered();
    const stop = dom.root(root);

    stop();
    timeline.transact(tx => tx.updateItem('b', { start: 3000 }));

    expect(b.style.transform).toBe('translateX(200px)');
  });
});

describe('the element of an Item when the Viewport changes', () => {
  it('stays where it is on a pan, which moves the content element around it', () => {
    const { view, b } = mountRegistered();

    view.panBy(50);

    expect(b.style.transform).toBe('translateX(200px)');
  });

  it('gets the position and the width of the new zoom', () => {
    const { view, b } = mountRegistered();

    view.zoomBy(2);

    expect(b.style.transform).toBe('translateX(400px)');
    expect(b.style.width).toBe('200px');
  });

  it('stays where it is after the cleanup of the root ran', () => {
    const { view, dom, root, b } = mountRegistered();
    const stop = dom.root(root);

    stop();
    view.zoomBy(2);

    expect(b.style.transform).toBe('translateX(200px)');
  });
});

describe('the element of a Point', () => {
  it('gets its position and no width', () => {
    const view = createView(createTimeline({ plugins: editorPreset(), defaultItems: [{ id: 'marker', start: 3000 }] }));
    const dom = createViewDom(view);
    const root = document.createElement('div');
    const marker = document.createElement('div');
    root.append(marker);
    document.body.replaceChildren(root);

    dom.item('marker', marker);
    dom.root(root);

    expect(marker.style.transform).toBe('translateX(300px)');
    expect(marker.style.width).toBe('');
  });
});

describe('an element registered for an id that is not an Item', () => {
  it('gets no position', () => {
    const { dom, root } = mount();
    const stray = document.createElement('div');
    root.append(stray);
    dom.root(root);

    dom.item('missing', stray);

    expect(stray.style.transform).toBe('');
  });
});

describe('the element of an Item during a Preview', () => {
  it('is where a beforeCommit hook puts it in the Preview, though it is not one of the Items of the Preview', () => {
    const { timeline, a } = mountRegistered();
    // `a` moves with `b`, as a ripple would move it.
    timeline.use({
      name: 'follow',
      beforeCommit(tx, { edit }) {
        const moved = edit.items.updated.b;
        if (moved) {
          tx.updateItem('a', { start: moved[1].start - moved[0].start });
        }
      },
    });
    timeline.commands.select({ ids: ['b'] });

    showChange(timeline, { kind: 'move', delta: 500, trackDelta: 0 });

    expect([a.style.transform, timeline.getItem('a')?.start]).toEqual(['translateX(50px)', 0]);
  });

  it('is placed for an Item that only the Preview has, such as a part that a hook adds', () => {
    const { timeline, dom, content } = mountRegistered();
    timeline.use({ name: 'cut', beforeCommit: (tx, context) => void splitItem(context.timeline, tx, 'a', 400) });
    timeline.commands.select({ ids: ['b'] });
    showChange(timeline, { kind: 'move', delta: 100, trackDelta: 0 });
    const [added = ''] = [...(timeline.state.preview.get()?.items.keys() ?? [])].filter(id => !timeline.getItem(id));
    const part = document.createElement('div');
    content.append(part);

    dom.item(added, part);

    expect([part.style.transform, part.style.width]).toEqual(['translateX(40px)', '60px']);
  });
});
