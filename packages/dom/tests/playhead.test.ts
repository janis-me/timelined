import { createTimeline, createView } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { mountRegistered } from './fixtures/mount';

/** The View is 400 px wide. */
function mountPlayhead() {
  const fixture = mountRegistered();
  const playhead = document.createElement('div');
  fixture.root.append(playhead);
  fixture.view.setWidth(400);
  return { ...fixture, playhead, unregister: fixture.dom.playhead(playhead) };
}

function frames(count: number): Promise<void> {
  return new Promise(resolve => {
    const next = (left: number): void => {
      if (left === 0) {
        resolve();
      } else {
        requestAnimationFrame(() => next(left - 1));
      }
    };
    next(count);
  });
}

// The zoom of the fixture is 0.1 px per time unit, so the time 1000 is at 100 px.
describe('the Playhead element', () => {
  it('is at the px of the current time when it registers', () => {
    const { timeline, dom, root } = mountPlayhead();
    const late = document.createElement('div');
    root.append(late);
    timeline.commands.seek({ time: 1000 });

    dom.playhead(late);

    expect(late.style.transform).toBe('translateX(100px)');
  });

  it('moves to the time of a seek', () => {
    const { timeline, playhead } = mountPlayhead();

    timeline.commands.seek({ time: 1000 });

    expect(playhead.style.transform).toBe('translateX(100px)');
  });

  it('moves against a pan, because its place is measured from the left edge of the Viewport', () => {
    const { timeline, view, playhead } = mountPlayhead();
    timeline.commands.seek({ time: 1000 });

    view.panBy(50);

    expect(playhead.style.transform).toBe('translateX(50px)');
  });

  it('moves with a zoom', () => {
    const { timeline, view, playhead } = mountPlayhead();
    timeline.commands.seek({ time: 1000 });

    view.zoomBy(2);

    expect(playhead.style.transform).toBe('translateX(200px)');
  });

  it('moves in every frame while the Clock is playing', async () => {
    const { timeline, playhead } = mountPlayhead();
    const now = vi.spyOn(performance, 'now').mockReturnValue(10_000);
    onTestFinished(() => now.mockRestore());
    timeline.commands.play();

    now.mockReturnValue(10_050);
    await frames(1);

    expect(playhead.style.transform).toBe('translateX(5px)');
  });

  it('stays where it is after a pause', async () => {
    const { timeline, playhead } = mountPlayhead();
    timeline.commands.play();
    await frames(10);
    timeline.commands.pause();
    const paused = playhead.style.transform;

    await frames(10);

    expect(playhead.style.transform).toBe(paused);
  });

  it('is marked as hidden when its time is after the visible times', () => {
    const { timeline, playhead } = mountPlayhead();

    timeline.commands.seek({ time: 4010 });

    expect(playhead.hasAttribute('data-hidden')).toBe(true);
  });

  it('is marked as hidden when its time is before the visible times', () => {
    const { timeline, view, playhead } = mountPlayhead();
    // The visible times start at 500.
    view.panBy(50);

    timeline.commands.seek({ time: 490 });

    expect(playhead.hasAttribute('data-hidden')).toBe(true);
  });

  it('is not marked as hidden at the end of the visible times', () => {
    const { timeline, playhead } = mountPlayhead();

    timeline.commands.seek({ time: 4000 });

    expect(playhead.hasAttribute('data-hidden')).toBe(false);
  });

  it('stays where it is after its cleanup ran', () => {
    const { timeline, playhead, unregister } = mountPlayhead();

    unregister();
    timeline.commands.seek({ time: 1000 });

    expect(playhead.style.transform).toBe('translateX(0px)');
  });

  it('stays where it is after the cleanup of the root ran', () => {
    const { timeline, dom, root, playhead } = mountPlayhead();
    const stop = dom.root(root);

    stop();
    timeline.commands.seek({ time: 1000 });

    expect(playhead.style.transform).toBe('translateX(0px)');
  });
});

describe('the Playhead element after the cleanup of the root ran while the Clock was playing', () => {
  it('stays where it is', async () => {
    const { timeline, dom, root, playhead } = mountPlayhead();
    const stop = dom.root(root);
    timeline.commands.play();
    await frames(3);

    stop();
    const stopped = playhead.style.transform;
    await frames(10);

    expect(playhead.style.transform).toBe(stopped);
  });
});

describe('a native click on the Ruler', () => {
  function mountRuler() {
    const fixture = mountRegistered();
    const ruler = document.createElement('div');
    ruler.style.cssText = 'width: 400px; height: 20px';
    fixture.root.prepend(ruler);
    fixture.dom.ruler(ruler);
    return { ...fixture, ruler };
  }

  it('moves the Clock to the time under the pointer', async () => {
    const { timeline, ruler } = mountRuler();

    await userEvent.click(ruler, { position: { x: 100, y: 5 } });

    expect(timeline.now()).toBe(1000);
  });

  it('leaves the Selection as it is', async () => {
    const { timeline, ruler } = mountRuler();
    timeline.commands.select({ ids: ['a'] });

    await userEvent.click(ruler, { position: { x: 100, y: 5 } });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });

  it('on a control of the app inside the Ruler is left to the control', async () => {
    const { timeline, ruler } = mountRuler();
    const button = document.createElement('button');
    button.textContent = 'Loop';
    ruler.append(button);

    await userEvent.click(button);

    expect(timeline.now()).toBe(0);
  });

  it('changes nothing after the cleanup of the Ruler ran', async () => {
    const { timeline, dom, ruler } = mountRuler();
    const unregister = dom.ruler(ruler);

    unregister();
    await userEvent.click(ruler, { position: { x: 100, y: 5 } });

    expect(timeline.now()).toBe(0);
  });
});

describe('a drag on the Ruler', () => {
  function mountRuler(options?: { seekOnDrag: boolean }) {
    const fixture = mountRegistered();
    const ruler = document.createElement('div');
    ruler.style.cssText = 'width: 400px; height: 20px';
    fixture.root.prepend(ruler);
    fixture.dom.ruler(ruler, options);
    return { ...fixture, ruler };
  }

  /** `x` is in px from the left edge of the Ruler. Without `init`, the main button is down. */
  function pointer(type: string, ruler: HTMLElement, x: number, init: PointerEventInit = { button: 0, buttons: 1 }) {
    const event = new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      clientX: ruler.getBoundingClientRect().left + x,
      ...init,
    });
    ruler.dispatchEvent(event);
  }

  it('moves the Clock to the time under the pointer when the button goes down', () => {
    const { timeline, ruler } = mountRuler();

    pointer('pointerdown', ruler, 100);

    expect(timeline.now()).toBe(1000);
  });

  it('moves the Clock with the pointer, once per frame', async () => {
    const { timeline, ruler } = mountRuler();
    pointer('pointerdown', ruler, 100);

    pointer('pointermove', ruler, 150);
    pointer('pointermove', ruler, 250);
    const before = timeline.now();
    await frames(1);

    expect([before, timeline.now()]).toEqual([1000, 2500]);
  });

  it('captures the pointer on the root, so the moves arrive when the pointer leaves the Ruler', () => {
    const { root, ruler } = mountRuler();
    const capture = vi.spyOn(root, 'setPointerCapture');

    pointer('pointerdown', ruler, 100);

    expect(capture).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('ends when the button is released', async () => {
    const { timeline, ruler } = mountRuler();
    pointer('pointerdown', ruler, 100);
    pointer('pointerup', ruler, 100, { button: 0, buttons: 0 });

    pointer('pointermove', ruler, 250);
    await frames(1);

    expect(timeline.now()).toBe(1000);
  });

  it('ends when the button was released where no event reported it', async () => {
    const { timeline, ruler } = mountRuler();
    pointer('pointerdown', ruler, 100);

    pointer('pointermove', ruler, 250, { button: -1, buttons: 0 });
    await frames(1);

    expect(timeline.now()).toBe(1000);
  });

  it('does not start on a control of the app inside the Ruler', () => {
    const { timeline, ruler } = mountRuler();
    const button = document.createElement('button');
    ruler.append(button);

    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, buttons: 1, clientX: 100 }));

    expect(timeline.now()).toBe(0);
  });

  it('does not start with another button', () => {
    const { timeline, ruler } = mountRuler();

    pointer('pointerdown', ruler, 100, { button: 2, buttons: 2 });

    expect(timeline.now()).toBe(0);
  });

  it('does not start, so it neither captures the pointer nor marks the root, on a Timeline without the seek Command', () => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 1000 }] });
    const dom = createViewDom(createView(timeline));
    const root = document.createElement('div');
    const ruler = document.createElement('div');
    ruler.style.cssText = 'width: 400px; height: 20px';
    root.append(ruler);
    document.body.replaceChildren(root);
    dom.ruler(ruler);
    onTestFinished(dom.root(root));
    const capture = vi.spyOn(root, 'setPointerCapture');

    pointer('pointerdown', ruler, 100);

    expect([capture.mock.calls.length, root.hasAttribute('data-drag')]).toEqual([0, false]);
  });

  it('does nothing on a Ruler that registered with seekOnDrag off', async () => {
    const { timeline, ruler } = mountRuler({ seekOnDrag: false });

    pointer('pointerdown', ruler, 100);
    pointer('pointermove', ruler, 250);
    await frames(1);

    expect(timeline.now()).toBe(0);
  });

  it('still lets a click seek on a Ruler that registered with seekOnDrag off', async () => {
    const { timeline, ruler } = mountRuler({ seekOnDrag: false });

    await userEvent.click(ruler, { position: { x: 100, y: 5 } });

    expect(timeline.now()).toBe(1000);
  });

  it('keeps the Clock at time 0 when the pointer goes left of the Ruler', async () => {
    const { timeline, ruler, unregister } = mountRuler();
    onTestFinished(unregister);
    pointer('pointerdown', ruler, 100);

    pointer('pointermove', ruler, -50);
    await frames(1);

    expect(timeline.now()).toBe(0);
  });

  it('pans the View while the pointer stays near the right edge, and the Clock goes along', async () => {
    const { timeline, view, ruler, unregister } = mountRuler();
    // A drag left at an edge would pan on in the tests after it.
    onTestFinished(unregister);
    pointer('pointerdown', ruler, 100);
    pointer('pointermove', ruler, 395);
    await frames(1);
    const before = timeline.now();

    await frames(10);

    expect([view.state.viewport.get().start > 0, timeline.now() > before]).toEqual([true, true]);
  });
});
