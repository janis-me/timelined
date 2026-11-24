import { describe, expect, it } from 'vitest';
import { mount, mountRegistered } from './fixtures/mount';

/** A ResizeObserver reports after layout, so two frames are enough for it to have run. */
async function afterResize(): Promise<void> {
  for (let frames = 0; frames < 2; frames++) {
    await new Promise(resolve => {
      requestAnimationFrame(resolve);
    });
  }
}

// The lane of the fixture is 400 px wide.
describe('the width of the View', () => {
  it('is the width of a registered lane, once the browser has laid it out', async () => {
    const { view } = mountRegistered();

    await afterResize();

    expect(view.state.width.get()).toBe(400);
  });

  it('is the width of a lane that registers after the root', async () => {
    const { view, dom, root, lane } = mount();
    dom.root(root);

    dom.trackLane(undefined, lane);
    await afterResize();

    expect(view.state.width.get()).toBe(400);
  });

  it('is the width inside the padding of the lane, with fractions of a px', async () => {
    const { view, lane } = mountRegistered();

    lane.style.boxSizing = 'border-box';
    lane.style.padding = '0 10.25px';
    await afterResize();

    expect(view.state.width.get()).toBe(379.5);
  });

  it('stays as it is when the lane is hidden', async () => {
    const { view, lane } = mountRegistered();
    await afterResize();

    lane.style.display = 'none';
    await afterResize();

    expect(view.state.width.get()).toBe(400);
  });

  it('follows the lane when its width changes', async () => {
    const { view, lane } = mountRegistered();
    await afterResize();

    lane.style.width = '300px';
    await afterResize();

    expect(view.state.width.get()).toBe(300);
  });

  it('stays as it is when the lane changes after the cleanup of the root ran', async () => {
    const { view, dom, root, lane } = mountRegistered();
    const stop = dom.root(root);
    await afterResize();

    stop();
    lane.style.width = '300px';
    await afterResize();

    expect(view.state.width.get()).toBe(400);
  });

  it('stays as it is when the lane changes after the cleanup of the lane ran', async () => {
    const { view, dom, lane } = mountRegistered();
    const unregister = dom.trackLane(undefined, lane);
    await afterResize();

    unregister();
    lane.style.width = '300px';
    await afterResize();

    expect(view.state.width.get()).toBe(400);
  });
});
