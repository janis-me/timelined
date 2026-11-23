import { describe, expect, it } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';

describe('a content element', () => {
  it('gets the offset of the View as a transform', () => {
    const { content } = mountRegistered();

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('moves against a pan', () => {
    const { view, content } = mountRegistered();

    view.panBy(50);

    expect(content.style.transform).toBe('translateX(-50px)');
  });

  it('is back at 0 px after a zoom, which writes the Items again', () => {
    const { view, content } = mountRegistered();
    view.panBy(50);

    view.zoomBy(2);

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('gets the offset when the root registers after it', () => {
    const { view, dom, root, content } = mount();
    dom.content(content);
    view.panBy(50);

    dom.root(root);

    expect(content.style.transform).toBe('translateX(-50px)');
  });

  it('stays where it is after its cleanup ran', () => {
    const { view, dom, content } = mountRegistered();
    const unregister = dom.content(content);

    unregister();
    view.panBy(50);

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('that registered twice stays registered after the first cleanup ran', () => {
    const { view, dom, content } = mountRegistered();
    const firstCleanup = dom.content(content);
    dom.content(content);

    firstCleanup();
    view.panBy(50);

    expect(content.style.transform).toBe('translateX(-50px)');
  });
});

describe('an Item element after a pan and a zoom', () => {
  it('is measured from the new origin of the layout', () => {
    // After the pan the Viewport starts at 500. Item b starts 1500 time units later, which are 300 px at 0.2.
    const { view, b } = mountRegistered();
    view.panBy(50);

    view.zoomBy(2);

    expect(b.style.transform).toBe('translateX(300px)');
  });
});

// At 0.1 px per time unit, a pan of 50,001 px moves the Viewport to the time 500,010.
describe('a pan that takes the Viewport more than 50,000 px from the origin of the layout', () => {
  it('puts the content element back at 0 px', () => {
    const { view, content } = mountRegistered();

    view.panBy(50_001);

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('writes the Item elements from the new origin', () => {
    const { view, b } = mountRegistered();

    view.panBy(50_001);

    expect(b.style.transform).toBe('translateX(-49801px)');
  });

  it('gives an Item element that registers after it a position from the new origin', () => {
    const { view, dom, lane } = mountRegistered();
    const late = document.createElement('div');
    lane.append(late);
    view.panBy(50_001);

    dom.item('b', late);

    expect(late.style.transform).toBe('translateX(-49801px)');
  });
});
