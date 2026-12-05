import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { type Fixture, mount } from './fixtures/mount';

/** Several times the height of the window, so that a lane this far away is off screen with its margin. */
const FAR = window.innerHeight * 5;

/** The fixture with `px` of empty page above the root, and the width of the View set, so its Items are known. */
function mountBelow(px: number): Fixture {
  const fixture = mount();
  const spacer = document.createElement('div');
  spacer.style.height = `${px}px`;
  fixture.root.before(spacer);
  // Enough page below the lane to scroll it to the top of the window.
  const after = document.createElement('div');
  after.style.height = `${FAR * 2}px`;
  fixture.root.after(after);
  fixture.view.setWidth(400);
  return fixture;
}

/**
 * Two frames, for a test that checks that nothing changes: an IntersectionObserver reports after layout. A test that
 * waits for a change polls for it instead, as a slow machine can report later.
 */
async function afterLayout(): Promise<void> {
  for (let frames = 0; frames < 2; frames++) {
    await new Promise(resolve => {
      requestAnimationFrame(resolve);
    });
  }
}

afterEach(() => {
  window.scrollTo(0, 0);
});

describe('a lane that is far below the visible part of the page', () => {
  it('has no visible Items as soon as it registers', () => {
    const { view, dom, root, lane } = mountBelow(FAR);
    dom.root(root);

    dom.trackLane(undefined, lane);

    expect(view.visibleItems(undefined).get()).toEqual([]);
  });

  it('has no visible Items as soon as it registers on a page whose body is set to scroll', () => {
    const { view, dom, root, lane } = mountBelow(FAR);
    // The window scrolls the page then, so the visible part is the window and not the whole body.
    document.body.style.overflowY = 'auto';
    onTestFinished(() => {
      document.body.style.removeProperty('overflow-y');
    });
    dom.root(root);

    dom.trackLane(undefined, lane);

    expect(view.visibleItems(undefined).get()).toEqual([]);
  });

  it('has no visible Items when the root registers after it', () => {
    const { view, dom, root, lane } = mountBelow(FAR);
    dom.trackLane(undefined, lane);

    dom.root(root);

    expect(view.visibleItems(undefined).get()).toEqual([]);
  });

  it('has its Items once the page is scrolled to it', async () => {
    const { view, dom, root, lane } = mountBelow(FAR);
    dom.root(root);
    dom.trackLane(undefined, lane);

    window.scrollTo(0, FAR);

    await expect.poll(() => view.visibleItems(undefined).get()).toEqual(['a', 'b']);
  });

  it('has its Items again after its cleanup ran', () => {
    const { view, dom, root, lane } = mountBelow(FAR);
    dom.root(root);
    const unregister = dom.trackLane(undefined, lane);

    unregister();

    expect(view.visibleItems(undefined).get()).toEqual(['a', 'b']);
  });
});

describe('a lane that was off screen when the cleanup of the root ran', () => {
  it('has its Items again, because nothing watches it any more', () => {
    const { view, dom, root, lane } = mountBelow(FAR);
    const stop = dom.root(root);
    dom.trackLane(undefined, lane);

    stop();

    expect(view.visibleItems(undefined).get()).toEqual(['a', 'b']);
  });
});

describe('a lane in the visible part of the page', () => {
  it('has its Items as soon as it registers', () => {
    const { view, dom, root, lane } = mountBelow(0);
    dom.root(root);

    dom.trackLane(undefined, lane);

    expect(view.visibleItems(undefined).get()).toEqual(['a', 'b']);
  });

  it('has no visible Items once the page is scrolled far away from it', async () => {
    const { view, dom, root, lane } = mountBelow(0);
    dom.root(root);
    dom.trackLane(undefined, lane);

    window.scrollTo(0, FAR);

    await expect.poll(() => view.visibleItems(undefined).get()).toEqual([]);
  });

  it('keeps its Items when the page is scrolled after the cleanup of the root ran', async () => {
    const { view, dom, root, lane } = mountBelow(0);
    const stop = dom.root(root);
    dom.trackLane(undefined, lane);

    stop();
    window.scrollTo(0, FAR);
    await afterLayout();

    expect(view.visibleItems(undefined).get()).toEqual(['a', 'b']);
  });
});

describe('a lane in a panel that scrolls, 200 px high', () => {
  /** The fixture inside a panel, with `px` of empty panel above the root. */
  function mountInPanel(px: number): Fixture & { panel: HTMLElement } {
    const fixture = mount();
    const panel = document.createElement('div');
    panel.style.cssText = 'height: 200px; overflow-y: auto';
    const spacer = document.createElement('div');
    spacer.style.height = `${px}px`;
    const after = document.createElement('div');
    after.style.height = '2000px';
    panel.append(spacer, fixture.root, after);
    document.body.replaceChildren(panel);
    fixture.view.setWidth(400);
    return { ...fixture, panel };
  }

  it('has no visible Items when it is far below the visible part of the panel', () => {
    const { view, dom, root, lane } = mountInPanel(1000);
    dom.root(root);

    dom.trackLane(undefined, lane);

    expect(view.visibleItems(undefined).get()).toEqual([]);
  });

  it('still has no visible Items after the browser reported it', async () => {
    const { view, dom, root, lane } = mountInPanel(1000);
    dom.root(root);
    dom.trackLane(undefined, lane);

    await afterLayout();

    expect(view.visibleItems(undefined).get()).toEqual([]);
  });

  it('has its Items when it is less than half the height of the panel below its visible part', async () => {
    // The lane starts 280 px down the panel, which shows 200 px and has a margin of 100 px.
    const { view, dom, root, lane } = mountInPanel(240);
    dom.root(root);
    dom.trackLane(undefined, lane);

    await expect.poll(() => view.visibleItems(undefined).get()).toEqual(['a', 'b']);
  });

  it('has its Items once the panel is scrolled to it', async () => {
    const { view, dom, root, lane, panel } = mountInPanel(1000);
    dom.root(root);
    dom.trackLane(undefined, lane);

    panel.scrollTop = 1000;

    await expect.poll(() => view.visibleItems(undefined).get()).toEqual(['a', 'b']);
  });
});
