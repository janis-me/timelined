import { describe, expect, it } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';

/**
 * The View is 400 px wide at 0.1 px per time unit: `a` is from 0 to 100 px and `b` from 200 to 300 px. A drag of `a`
 * by 95 px brings its end 5 px before the start of `b`, so it snaps to the time 2000.
 */
function mountGuide() {
  const fixture = mountRegistered();
  const guide = document.createElement('div');
  fixture.root.append(guide);
  fixture.view.setWidth(400);
  const unregister = fixture.dom.snapGuide(guide);
  const dragAToNearB = () => {
    fixture.view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 50, trackIndex: 0 });
    fixture.view.input({ type: 'dragMove', x: 145, trackIndex: 0 });
  };
  return { ...fixture, guide, unregister, dragAToNearB };
}

describe('the snap guide element', () => {
  it('is marked as hidden while no drag snaps', () => {
    const { guide } = mountGuide();

    expect(guide.hasAttribute('data-hidden')).toBe(true);
  });

  it('is at the px of the time that a drag snapped to', () => {
    const { guide, dragAToNearB } = mountGuide();

    dragAToNearB();

    expect([guide.style.transform, guide.hasAttribute('data-hidden')]).toEqual(['translateX(200px)', false]);
  });

  it('is at the snap of a Preview that the app shows, as a drag of its own', () => {
    const { timeline, guide } = mountGuide();

    timeline.setPreview({ ids: ['a'], write: () => undefined, snap: { time: 1000, source: 'markers' } });

    expect([guide.style.transform, guide.dataset.source]).toEqual(['translateX(100px)', 'markers']);
  });

  it('names the source of the time in data-source, so CSS can style or hide the guide for each source', () => {
    const { guide, dragAToNearB } = mountGuide();

    dragAToNearB();

    expect(guide.dataset.source).toBe('items');
  });

  it('is placed from the left edge of the Viewport, after a pan', () => {
    const { view, guide } = mountGuide();
    // The Viewport starts at 500, so `a` is from -50 to 50 px and `b` from 150 to 250 px.
    view.panBy(50);

    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 0, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 95, trackIndex: 0 });

    expect(guide.style.transform).toBe('translateX(150px)');
  });

  it('is marked as hidden again when the drag ends', () => {
    const { view, guide, dragAToNearB } = mountGuide();
    dragAToNearB();

    view.input({ type: 'dragEnd', cancelled: false });

    expect(guide.hasAttribute('data-hidden')).toBe(true);
  });

  it('has no data-source when the drag ends, so CSS that shows the guide for a source does not show it hidden', () => {
    const { view, guide, dragAToNearB } = mountGuide();
    dragAToNearB();

    view.input({ type: 'dragEnd', cancelled: false });

    expect(guide.hasAttribute('data-source')).toBe(false);
  });

  it('is written when it registers during a drag that snapped', () => {
    const { dom, root, dragAToNearB } = mountGuide();
    dragAToNearB();
    const late = document.createElement('div');
    root.append(late);

    dom.snapGuide(late);

    expect(late.style.transform).toBe('translateX(200px)');
  });

  it('is not written before the root registers, and is marked as hidden when it does', () => {
    const { dom, root } = mount();
    const guide = document.createElement('div');
    root.append(guide);

    dom.snapGuide(guide);
    const before = guide.hasAttribute('data-hidden');
    dom.root(root);

    expect([before, guide.hasAttribute('data-hidden')]).toEqual([false, true]);
  });

  it('is not written after its cleanup ran', () => {
    const { guide, unregister, dragAToNearB } = mountGuide();
    unregister();

    dragAToNearB();

    expect(guide.style.transform).toBe('');
  });
});
