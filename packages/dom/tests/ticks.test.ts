import { describe, expect, it } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';

function tickElement(root: HTMLElement): HTMLElement {
  const element = document.createElement('div');
  root.append(element);
  return element;
}

// The zoom of the fixture is 0.1 px per time unit, so the time 1000 is at 100 px.
describe('the element of a tick', () => {
  it('gets the position of its time as a transform', () => {
    const { dom, root } = mountRegistered();
    const element = tickElement(root);

    dom.tick(1000, element);

    expect(element.style.transform).toBe('translateX(100px)');
  });

  it('gets its position when the root registers after it', () => {
    const { dom, root } = mount();
    const element = tickElement(root);
    dom.tick(1000, element);

    dom.root(root);

    expect(element.style.transform).toBe('translateX(100px)');
  });

  it('stays where it is on a pan, which moves the content element around it', () => {
    const { view, dom, root } = mountRegistered();
    const element = tickElement(root);
    dom.tick(1000, element);

    view.panBy(50);

    expect(element.style.transform).toBe('translateX(100px)');
  });

  it('moves when the zoom changes', () => {
    const { view, dom, root } = mountRegistered();
    const element = tickElement(root);
    dom.tick(1000, element);

    view.zoomBy(2);

    expect(element.style.transform).toBe('translateX(200px)');
  });

  it('stays where it is after its cleanup ran', () => {
    const { view, dom, root } = mountRegistered();
    const element = tickElement(root);
    const unregister = dom.tick(1000, element);

    unregister();
    view.zoomBy(2);

    expect(element.style.transform).toBe('translateX(100px)');
  });

  it('moves to another time when it registers again with that time', () => {
    const { dom, root } = mountRegistered();
    const element = tickElement(root);
    dom.tick(1000, element);

    dom.tick(2000, element);

    expect(element.style.transform).toBe('translateX(200px)');
  });

  it('keeps the later time after the cleanup of the earlier registration ran', () => {
    const { view, dom, root } = mountRegistered();
    const element = tickElement(root);
    const firstCleanup = dom.tick(1000, element);
    dom.tick(2000, element);

    firstCleanup();
    view.zoomBy(2);

    expect(element.style.transform).toBe('translateX(400px)');
  });
});
