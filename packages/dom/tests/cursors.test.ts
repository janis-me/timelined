import { editingPlugin } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import '@timelined/dom/base.css';
import { describe, expect, it } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';

const MAIN = { button: 0, buttons: 1 };

/** `x` is in px from the left edge of the element. Without `init`, the main button is down. */
function pointer(type: string, element: HTMLElement, x: number, init: PointerEventInit = MAIN): void {
  const box = element.getBoundingClientRect();
  element.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: 'mouse',
      clientX: box.left + x,
      clientY: box.top + 5,
      ...init,
    }),
  );
}

/** A handle as the React adapter renders it, inside the Item `a`. */
function handleIn(fixture: ReturnType<typeof mountRegistered>, edge: 'start' | 'end'): HTMLElement {
  const handle = document.createElement('div');
  handle.dataset.timelined = 'resize-handle';
  handle.dataset.edge = edge;
  handle.style.cssText = `position: absolute; top: 0; ${edge === 'end' ? 'right' : 'left'}: 0; width: 8px; height: 20px`;
  fixture.a.append(handle);
  fixture.dom.resizeHandle(edge, handle);
  return handle;
}

describe('the element of an Item', () => {
  it('has data-selectable, data-movable and data-resizable="both" with the Plugins of an editor', () => {
    const { a } = mountRegistered();

    expect([a.hasAttribute('data-selectable'), a.hasAttribute('data-movable'), a.dataset.resizable]).toEqual([
      true,
      true,
      'both',
    ]);
  });

  it('has none of them without the Plugins that bring the Commands', () => {
    const { timeline, a } = mountRegistered();

    timeline.setOptions({ plugins: editorPreset({ selection: false, editing: false }) });

    expect([
      a.hasAttribute('data-selectable'),
      a.hasAttribute('data-movable'),
      a.hasAttribute('data-resizable'),
    ]).toEqual([false, false, false]);
  });

  it('has no data-movable while its options keep it in place', () => {
    const { timeline, a } = mountRegistered();

    timeline.transact(tx => tx.updateItem('a', { options: { movable: false } }));

    expect(a.hasAttribute('data-movable')).toBe(false);
  });

  it('has data-resizable with the one edge that its options let a resize move', () => {
    const { timeline, a } = mountRegistered();

    timeline.transact(tx => tx.updateItem('a', { options: { resizable: 'end' } }));

    expect(a.dataset.resizable).toBe('end');
  });

  it('has no data-resizable as a Point, which has no edge to move', () => {
    const { timeline, dom, content } = mountRegistered();
    timeline.transact(tx => tx.addItem({ id: 'marker', start: 500 }));
    const marker = document.createElement('div');
    content.append(marker);

    dom.item('marker', marker);

    expect([marker.hasAttribute('data-movable'), marker.hasAttribute('data-resizable')]).toEqual([true, false]);
  });

  it('has nothing to drag while its options keep it out of the Selection, to which every edit is made', () => {
    const { timeline, a } = mountRegistered();

    timeline.transact(tx => tx.updateItem('a', { options: { selectable: false } }));

    expect([
      a.hasAttribute('data-selectable'),
      a.hasAttribute('data-movable'),
      a.hasAttribute('data-resizable'),
    ]).toEqual([false, false, false]);
  });
});

describe('the abilities of an Item', () => {
  it('follow a Plugin that is added with use', () => {
    const { timeline, a } = mountRegistered();
    timeline.setOptions({ plugins: editorPreset({ editing: false }) });
    const before = a.hasAttribute('data-movable');

    timeline.use(editingPlugin());

    expect([before, a.hasAttribute('data-movable')]).toEqual([false, true]);
  });

  it('follow a Point that becomes a Span', () => {
    const { timeline, dom, content } = mountRegistered();
    timeline.transact(tx => tx.addItem({ id: 'marker', start: 500 }));
    const marker = document.createElement('div');
    content.append(marker);
    dom.item('marker', marker);

    timeline.transact(tx => tx.updateItem('marker', { duration: 500 }));

    expect(marker.dataset.resizable).toBe('both');
  });
});

/** A Ruler of 400 by 20 px above the lane. */
function rulerIn(fixture: ReturnType<typeof mountRegistered>): HTMLElement {
  const ruler = document.createElement('div');
  ruler.dataset.timelined = 'ruler';
  ruler.style.cssText = 'width: 400px; height: 20px';
  fixture.root.prepend(ruler);
  fixture.dom.ruler(ruler);
  return ruler;
}

describe('a Ruler', () => {
  it('has data-seekable when it registers before the root', () => {
    const fixture = mount();
    const ruler = document.createElement('div');
    fixture.root.prepend(ruler);
    fixture.dom.ruler(ruler);

    fixture.dom.root(fixture.root);

    expect(ruler.hasAttribute('data-seekable')).toBe(true);
  });

  it('has data-seekable while a Plugin brings the seek Command, and loses it without', () => {
    const fixture = mountRegistered();
    const ruler = document.createElement('div');
    fixture.root.prepend(ruler);
    fixture.dom.ruler(ruler);
    const before = ruler.hasAttribute('data-seekable');

    fixture.timeline.setOptions({ plugins: editorPreset({ playback: false }) });

    expect([before, ruler.hasAttribute('data-seekable')]).toEqual([true, false]);
  });

  it('loses data-seekable when its cleanup runs, as a click on it seeks no more', () => {
    const fixture = mountRegistered();
    const ruler = document.createElement('div');
    fixture.root.prepend(ruler);
    const unregister = fixture.dom.ruler(ruler);

    unregister();

    expect(ruler.hasAttribute('data-seekable')).toBe(false);
  });
});

describe('the root', () => {
  it('has aria-multiselectable while a Plugin brings the select Command, and loses it without', () => {
    const { timeline, root } = mountRegistered();
    const before = root.getAttribute('aria-multiselectable');

    timeline.setOptions({ plugins: editorPreset({ selection: false }) });

    expect([before, root.hasAttribute('aria-multiselectable')]).toEqual(['true', false]);
  });

  it('has data-drag="move" while a drag moves Items, and loses it when the drag ends', () => {
    const { root, lane, a } = mountRegistered();
    pointer('pointerdown', a, 10);
    pointer('pointermove', lane, 40);
    const during = root.dataset.drag;

    pointer('pointerup', lane, 40, { button: 0, buttons: 0 });

    expect([during, root.hasAttribute('data-drag')]).toEqual(['move', false]);
  });

  it('has data-drag="resize" while a drag on a handle resizes', () => {
    const fixture = mountRegistered();
    const handle = handleIn(fixture, 'end');
    pointer('pointerdown', handle, 4);

    pointer('pointermove', fixture.lane, 140);

    expect(fixture.root.dataset.drag).toBe('resize');
  });

  it('has data-drag="seek" while a drag on the Ruler moves the Clock', () => {
    const fixture = mountRegistered();
    const ruler = rulerIn(fixture);

    pointer('pointerdown', ruler, 50);

    expect(fixture.root.dataset.drag).toBe('seek');
  });

  it('has data-drag="pan" while the middle button pans, and loses it when the button is released', () => {
    const { root, lane } = mountRegistered();
    pointer('pointerdown', lane, 300, { button: 1, buttons: 4 });
    const during = root.dataset.drag;

    pointer('pointerup', lane, 300, { button: 1, buttons: 0 });

    expect([during, root.hasAttribute('data-drag')]).toEqual(['pan', false]);
  });

  it('loses data-drag when the browser cancels the pointer', () => {
    const { root, lane, a } = mountRegistered();
    pointer('pointerdown', a, 10);
    pointer('pointermove', lane, 40);

    pointer('pointercancel', lane, 40, { button: 0, buttons: 0 });

    expect(root.hasAttribute('data-drag')).toBe(false);
  });

  it('loses data-drag when its cleanup runs during a drag', () => {
    const { dom, root, lane, a } = mount();
    dom.item('a', a);
    dom.trackLane(undefined, lane);
    const stop = dom.root(root);
    pointer('pointerdown', a, 10);
    pointer('pointermove', lane, 40);

    stop();

    expect(root.hasAttribute('data-drag')).toBe(false);
  });
});

describe('with base.css, the cursor', () => {
  it('is grab over an Item that a drag can move', () => {
    const { a } = mountRegistered();

    expect(getComputedStyle(a).cursor).toBe('grab');
  });

  it('is ew-resize over a handle at an edge that a resize can move', () => {
    const fixture = mountRegistered();

    expect(getComputedStyle(handleIn(fixture, 'end')).cursor).toBe('ew-resize');
  });

  it('is not ew-resize over a handle at an edge that its options keep in place', () => {
    const fixture = mountRegistered();
    fixture.timeline.transact(tx => tx.updateItem('a', { options: { resizable: 'start' } }));

    expect(getComputedStyle(handleIn(fixture, 'end')).cursor).not.toBe('ew-resize');
  });

  it('is grabbing everywhere in the root while a drag moves Items', () => {
    const { root, lane, a } = mountRegistered();
    pointer('pointerdown', a, 10);

    pointer('pointermove', lane, 40);

    expect([getComputedStyle(root).cursor, getComputedStyle(lane).cursor]).toEqual(['grabbing', 'grabbing']);
  });

  it('is grabbing over a resize handle while a drag moves Items', () => {
    const fixture = mountRegistered();
    const handle = handleIn(fixture, 'end');
    pointer('pointerdown', fixture.a, 10);

    pointer('pointermove', fixture.lane, 40);

    expect(getComputedStyle(handle).cursor).toBe('grabbing');
  });

  it('is pointer over an Item that a click can select but no drag can move', () => {
    const { timeline, a } = mountRegistered();

    timeline.setOptions({ plugins: editorPreset({ editing: false }) });

    expect(getComputedStyle(a).cursor).toBe('pointer');
  });

  it('is pointer over a Ruler that a click can seek on', () => {
    expect(getComputedStyle(rulerIn(mountRegistered())).cursor).toBe('pointer');
  });
});
