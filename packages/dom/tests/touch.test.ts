import { createTimeline, createView, type PointerDown } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { editorPreset } from '@timelined/presets';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountRegistered } from './fixtures/mount';

/**
 * An event of a finger. `x` and `y` are in px from the left and top edge of the element. The id is one that no real
 * pointer has.
 */
function finger(type: string, element: HTMLElement, x: number, y = 5, init: PointerEventInit = {}): PointerEvent {
  const box = element.getBoundingClientRect();
  const lifted = type === 'pointerup' || type === 'pointercancel';
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 7,
    pointerType: 'touch',
    button: 0,
    buttons: lifted ? 0 : 1,
    clientX: box.left + x,
    clientY: box.top + y,
    ...init,
  });
  element.dispatchEvent(event);
  return event;
}

/** A `touchmove` on the element, as the browser sends it next to the pointer events. Returns whether it was cancelled. */
function touchMoveCancelled(element: HTMLElement): boolean {
  const event = new TouchEvent('touchmove', { bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  return event.defaultPrevented;
}

function nextFrame(): Promise<void> {
  return new Promise(resolve => {
    requestAnimationFrame(() => resolve());
  });
}

/** Only the timers, so a frame still comes. */
function fakeTimers(): void {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
}

/** The Item `a` is at 0 px and 100 px wide, at 0.1 px per ms, with an 8 px handle inside it at its end. */
function mountWithHandle() {
  const fixture = mountRegistered();
  const handle = document.createElement('div');
  handle.style.cssText = 'position: absolute; top: 0; right: 0; width: 8px; height: 20px';
  fixture.a.append(handle);
  fixture.dom.resizeHandle('end', handle);
  return { ...fixture, handle };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('a finger that goes down in a lane and moves sideways', () => {
  it('pans against the direction of the move, so the content follows the finger', async () => {
    const { lane, content } = mountRegistered();

    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 60);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-40px)');
  });

  it('pans by the sum of the moves of one frame', async () => {
    const { lane, content } = mountRegistered();

    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 90);
    finger('pointermove', lane, 60);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-40px)');
  });

  it('does not pan while the finger moved 6 px or less', async () => {
    const { lane, content } = mountRegistered();

    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 94);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('does not pan for a move that is more up than sideways, which the browser takes to scroll the page', async () => {
    const { lane, content } = mountRegistered();

    finger('pointerdown', lane, 100, 50);
    finger('pointermove', lane, 90, 20);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('pans when it starts on an Item, and does not move the Item', async () => {
    const { timeline, lane, content, a } = mountRegistered();

    finger('pointerdown', a, 50);
    finger('pointermove', lane, 20);
    await nextFrame();

    expect([content.style.transform, timeline.state.preview.get()]).toEqual(['translateX(-30px)', null]);
  });

  it('says on the root that it pans', () => {
    const { root, lane } = mountRegistered();

    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 60);

    expect(root.getAttribute('data-drag')).toBe('pan');
  });

  it('ends when the finger lifts', async () => {
    const { root, lane, content } = mountRegistered();

    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 60);
    finger('pointerup', lane, 60);
    finger('pointermove', lane, 20);
    await nextFrame();

    expect([content.style.transform, root.hasAttribute('data-drag')]).toEqual(['translateX(-40px)', false]);
  });

  it('ends when the browser takes the gesture and cancels the pointer', async () => {
    const { lane, content } = mountRegistered();

    finger('pointerdown', lane, 100);
    finger('pointercancel', lane, 100);
    finger('pointermove', lane, 60);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });

  it('goes on when the pressed element loses the capture of the pointer to the root', async () => {
    const { lane, content } = mountRegistered();

    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 60);
    finger('lostpointercapture', lane, 60);
    finger('pointermove', lane, 20);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-80px)');
  });

  it('ends when the root loses the capture of the pointer', async () => {
    const { root, lane, content } = mountRegistered();

    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 60);
    await nextFrame();
    finger('lostpointercapture', root, 60);
    finger('pointermove', lane, 20);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-40px)');
  });

  it('ignores a pen that hovers, which has no button down', async () => {
    const { lane, content } = mountRegistered();

    finger('pointermove', lane, 100, 5, { pointerType: 'pen', buttons: 0 });
    finger('pointermove', lane, 60, 5, { pointerType: 'pen', buttons: 0 });
    await nextFrame();

    expect(content.style.transform).toBe('translateX(0px)');
  });
});

describe('the touchmove of a finger in a lane', () => {
  it('is left to the browser while the finger has not moved far, so the page can still scroll', () => {
    const { lane } = mountRegistered();

    finger('pointerdown', lane, 100);

    expect(touchMoveCancelled(lane)).toBe(false);
  });

  it('is cancelled while the finger pans, so the browser does not scroll too', () => {
    const { lane } = mountRegistered();

    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 60);

    expect(touchMoveCancelled(lane)).toBe(true);
  });

  it('is left to the browser again after the finger lifted', () => {
    const { lane } = mountRegistered();

    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 60);
    finger('pointerup', lane, 60);

    expect(touchMoveCancelled(lane)).toBe(false);
  });
});

describe('a finger that rests on an Item for 250 ms', () => {
  it('picks the Item up, which then moves with the finger', async () => {
    fakeTimers();
    const { lane, a } = mountRegistered();

    finger('pointerdown', a, 10);
    vi.advanceTimersByTime(250);
    finger('pointermove', lane, 60);
    await nextFrame();

    expect(a.style.transform).toBe('translateX(50px)');
  });

  it('marks the Item as dragged before the finger moves', () => {
    fakeTimers();
    const { a } = mountRegistered();

    finger('pointerdown', a, 10);
    vi.advanceTimersByTime(250);

    expect(a.hasAttribute('data-dragging')).toBe(true);
  });

  it('does not pick it up before 250 ms', () => {
    fakeTimers();
    const { timeline, a } = mountRegistered();

    finger('pointerdown', a, 10);
    vi.advanceTimersByTime(249);

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('does not pick it up when the finger moved more than 5 px in that time', () => {
    fakeTimers();
    const { timeline, a } = mountRegistered();

    finger('pointerdown', a, 10, 5);
    finger('pointermove', a, 10, 11);
    vi.advanceTimersByTime(250);

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('does not pick it up when the finger lifted before', () => {
    fakeTimers();
    const { timeline, a } = mountRegistered();

    finger('pointerdown', a, 10);
    finger('pointerup', a, 10);
    vi.advanceTimersByTime(250);

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('still pans after the rest when the Item cannot move', async () => {
    fakeTimers();
    const { timeline, a, content } = mountRegistered();
    timeline.transact(tx => tx.updateItem('a', { options: { movable: false } }));

    finger('pointerdown', a, 50);
    vi.advanceTimersByTime(250);
    finger('pointermove', a, 10);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-40px)');
  });

  it('cancels the touchmove, so the page does not scroll while the Item moves up or down', () => {
    fakeTimers();
    const { a } = mountRegistered();

    finger('pointerdown', a, 10);
    vi.advanceTimersByTime(250);

    expect(touchMoveCancelled(a)).toBe(true);
  });

  it('drops the Item where the finger lifts', async () => {
    fakeTimers();
    const { timeline, lane, a } = mountRegistered();

    finger('pointerdown', a, 10);
    vi.advanceTimersByTime(250);
    finger('pointermove', lane, 60);
    await nextFrame();
    finger('pointerup', lane, 60);

    expect(timeline.getItem('a')?.start).toBe(500);
  });

  it('puts the Item back when the browser cancels the pointer', async () => {
    fakeTimers();
    const { timeline, lane, a } = mountRegistered();

    finger('pointerdown', a, 10);
    vi.advanceTimersByTime(250);
    finger('pointermove', lane, 60);
    await nextFrame();
    finger('pointercancel', lane, 60);

    expect([timeline.getItem('a')?.start, timeline.state.preview.get()]).toEqual([0, null]);
  });

  it('cancels the context menu that a long press opens', () => {
    const { a } = mountRegistered();
    finger('pointerdown', a, 10);

    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    a.dispatchEvent(menu);

    expect(menu.defaultPrevented).toBe(true);
  });
});

describe('a finger that rests on empty space of a lane', () => {
  it('still pans when it moves sideways after 250 ms, as nothing is picked up there', async () => {
    fakeTimers();
    const { lane, content } = mountRegistered();

    finger('pointerdown', lane, 150, 50);
    vi.advanceTimersByTime(250);
    finger('pointermove', lane, 110, 50);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-40px)');
  });
});

describe('the context menu without a finger down', () => {
  it('is left to the page', () => {
    const { a } = mountRegistered();

    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    a.dispatchEvent(menu);

    expect(menu.defaultPrevented).toBe(false);
  });
});

describe('a finger on the handle at the end of a selected Item', () => {
  it('makes the Item wider at once, without a rest', async () => {
    const { timeline, lane, a, handle } = mountWithHandle();
    timeline.commands.select({ ids: ['a'] });

    finger('pointerdown', handle, 4);
    finger('pointermove', lane, 146);
    await nextFrame();

    expect(a.style.width).toBe('150px');
  });

  it('does not resize while the finger moved less than 6 px', async () => {
    const { timeline, lane, handle } = mountWithHandle();
    timeline.commands.select({ ids: ['a'] });

    finger('pointerdown', handle, 4);
    finger('pointermove', lane, 101);
    await nextFrame();

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('cancels the touchmove from the press on, so a drift up or down does not scroll the page', () => {
    const { timeline, handle } = mountWithHandle();
    timeline.commands.select({ ids: ['a'] });

    finger('pointerdown', handle, 4);

    expect(touchMoveCancelled(handle)).toBe(true);
  });
});

describe('a finger on the handle of an Item that is not selected', () => {
  it('pans, as on the Item, so a swipe that starts on an edge resizes nothing', async () => {
    const { timeline, lane, content, handle } = mountWithHandle();

    finger('pointerdown', handle, 4);
    finger('pointermove', lane, 56);
    await nextFrame();

    expect([content.style.transform, timeline.state.preview.get()]).toEqual(['translateX(-40px)', null]);
  });
});

describe('a mouse on the handle of an Item that is not selected', () => {
  it('still resizes', async () => {
    const { lane, a, handle } = mountWithHandle();
    const mouse = { pointerId: 1, pointerType: 'mouse' };

    finger('pointerdown', handle, 4, 5, mouse);
    finger('pointermove', lane, 146, 5, mouse);
    await nextFrame();

    expect(a.style.width).toBe('150px');
  });
});

describe('two fingers in a lane', () => {
  const SECOND = { pointerId: 8 };

  /** One finger at 100 px and one at 200 px of the lane: the time 1500 is between them, at 0.1 px per ms. */
  function twoFingersDown() {
    const fixture = mountRegistered();
    finger('pointerdown', fixture.lane, 100);
    finger('pointerdown', fixture.lane, 200, 5, SECOND);
    return fixture;
  }

  it('zoom in when they move apart, around the time that was between them', async () => {
    const { view, lane } = twoFingersDown();

    finger('pointermove', lane, 50);
    finger('pointermove', lane, 250, 5, SECOND);
    await nextFrame();

    expect(view.state.viewport.get()).toEqual({ start: 750, zoom: 0.2 });
  });

  it('pan when they move together', async () => {
    const { view, lane } = twoFingersDown();

    finger('pointermove', lane, 60);
    finger('pointermove', lane, 160, 5, SECOND);
    await nextFrame();

    expect(view.state.viewport.get()).toEqual({ start: 400, zoom: 0.1 });
  });

  it('cancel the touchmove, so the browser does not zoom the page', () => {
    const { lane } = twoFingersDown();

    expect(touchMoveCancelled(lane)).toBe(true);
  });

  it('zoom to where one of them lifted, when that is not where it last moved', () => {
    const { view, lane } = twoFingersDown();

    finger('pointerup', lane, 300, 5, SECOND);

    expect(view.state.viewport.get()).toEqual({ start: 500, zoom: 0.2 });
  });

  it('keep the zoom of the last move when the browser takes one of them, wherever that is', () => {
    const { view, lane } = twoFingersDown();

    finger('pointercancel', lane, 300, 5, SECOND);

    expect(view.state.viewport.get()).toEqual({ start: 0, zoom: 0.1 });
  });

  it('do nothing more once one of them lifted: the other one does not pan', async () => {
    const { view, lane } = twoFingersDown();

    finger('pointerup', lane, 200, 5, SECOND);
    finger('pointermove', lane, 20);
    await nextFrame();

    expect(view.state.viewport.get()).toEqual({ start: 0, zoom: 0.1 });
  });

  it('are done once both lifted: the next finger pans', async () => {
    const { lane, content } = twoFingersDown();
    finger('pointerup', lane, 200, 5, SECOND);
    finger('pointerup', lane, 100);

    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 60);
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-40px)');
  });

  it('ignore a third finger', async () => {
    const { view, lane } = twoFingersDown();
    const third = { pointerId: 9 };

    finger('pointerdown', lane, 300, 5, third);
    finger('pointermove', lane, 390, 5, third);
    finger('pointerup', lane, 390, 5, third);
    finger('pointermove', lane, 50);
    finger('pointermove', lane, 250, 5, SECOND);
    await nextFrame();

    expect(view.state.viewport.get()).toEqual({ start: 750, zoom: 0.2 });
  });

  it('end the pinch of the View when the root is taken away while they are down', () => {
    const { view, unregister } = twoFingersDown();

    unregister();

    expect(view.input({ type: 'pinchMove', x: 150, scale: 2 })).toBe(false);
  });

  it('release the capture of both when the root is taken away while they are down', () => {
    const { root, unregister } = twoFingersDown();
    vi.spyOn(root, 'hasPointerCapture').mockReturnValue(true);
    const release = vi.spyOn(root, 'releasePointerCapture').mockImplementation(() => undefined);

    unregister();

    expect(release.mock.calls).toEqual([[7], [8]]);
  });

  it('end when a move of one of them has no button down, as its release was missed', async () => {
    const { lane, content } = twoFingersDown();

    finger('pointermove', lane, 100, 5, { buttons: 0 });
    finger('pointerdown', lane, 100, 5, { pointerId: 9 });
    finger('pointermove', lane, 60, 5, { pointerId: 9 });
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-40px)');
  });

  it('end when the other one moves with no button down after one of them lifted', async () => {
    const { lane, content } = twoFingersDown();
    finger('pointerup', lane, 200, 5, SECOND);

    finger('pointermove', lane, 100, 5, { buttons: 0 });
    finger('pointerdown', lane, 100, 5, { pointerId: 9 });
    finger('pointermove', lane, 60, 5, { pointerId: 9 });
    await nextFrame();

    expect(content.style.transform).toBe('translateX(-40px)');
  });

  it('count from where the first one is when the second one lands, not from where it went down', async () => {
    const { view, lane } = mountRegistered();
    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 104);
    finger('pointerdown', lane, 204, 5, SECOND);

    finger('pointermove', lane, 104);
    await nextFrame();

    expect(view.state.viewport.get()).toEqual({ start: 0, zoom: 0.1 });
  });

  it('do not pick up the Item under the first one', () => {
    fakeTimers();
    const { timeline, lane, a } = mountRegistered();

    finger('pointerdown', a, 10);
    finger('pointerdown', lane, 200, 50, SECOND);
    vi.advanceTimersByTime(250);

    expect(timeline.state.preview.get()).toBeNull();
  });
});

describe('a second finger while the first one drags an Item', () => {
  it('is ignored: the Item still follows the first finger, and nothing zooms', async () => {
    fakeTimers();
    const { view, lane, a } = mountRegistered();
    finger('pointerdown', a, 10);
    vi.advanceTimersByTime(250);

    finger('pointerdown', lane, 300, 50, { pointerId: 8 });
    finger('pointermove', lane, 350, 50, { pointerId: 8 });
    finger('pointermove', lane, 60);
    await nextFrame();

    expect([a.style.transform, view.state.viewport.get().zoom]).toEqual(['translateX(50px)', 0.1]);
  });
});

describe('a finger that trembles less than 5 px while it rests on an Item', () => {
  it('still picks the Item up', () => {
    fakeTimers();
    const { a } = mountRegistered();

    finger('pointerdown', a, 10, 5);
    finger('pointermove', a, 12, 8);
    vi.advanceTimersByTime(250);

    expect(a.hasAttribute('data-dragging')).toBe(true);
  });
});

describe('a second finger while the first one pans', () => {
  it('makes the two a pinch, from where the pan has brought the View', async () => {
    const { view, lane } = mountRegistered();
    // The pan of 40 px, to a start of 400, is not sent yet when the second finger lands. Then the time 1500 is
    // between the fingers, at 110 px.
    finger('pointerdown', lane, 100);
    finger('pointermove', lane, 60);

    finger('pointerdown', lane, 160, 5, { pointerId: 8 });
    finger('pointermove', lane, 10);
    finger('pointermove', lane, 210, 5, { pointerId: 8 });
    await nextFrame();

    expect(view.state.viewport.get()).toEqual({ start: 950, zoom: 0.2 });
  });
});

describe('a finger on the Ruler', () => {
  function mountRuler(options?: { seekOnDrag: boolean }) {
    const fixture = mountRegistered();
    const ruler = document.createElement('div');
    ruler.style.cssText = 'width: 400px; height: 20px';
    fixture.root.prepend(ruler);
    fixture.dom.ruler(ruler, options);
    return { ...fixture, ruler };
  }

  it('moves the Clock to the time under it when it goes down', () => {
    const { timeline, ruler } = mountRuler();

    finger('pointerdown', ruler, 100);

    expect(timeline.now()).toBe(1000);
  });

  it('cancels the touchmove, so the page does not scroll while it seeks', () => {
    const { ruler } = mountRuler();

    finger('pointerdown', ruler, 100);

    expect(touchMoveCancelled(ruler)).toBe(true);
  });

  it('pans on a Ruler that does not seek on a drag', async () => {
    const { timeline, ruler, content } = mountRuler({ seekOnDrag: false });

    finger('pointerdown', ruler, 100);
    finger('pointermove', ruler, 60);
    await nextFrame();

    expect([content.style.transform, timeline.now()]).toEqual(['translateX(-40px)', 0]);
  });

  it('does not seek when it rests on a Ruler that does not seek on a drag', () => {
    fakeTimers();
    const { timeline, ruler } = mountRuler({ seekOnDrag: false });

    finger('pointerdown', ruler, 100);
    vi.advanceTimersByTime(250);

    expect(timeline.now()).toBe(0);
  });
});

describe('a finger that rests on empty space, with a Plugin that takes a drag there', () => {
  it('offers no drag, as a mouse starts none there either', () => {
    fakeTimers();
    const drag = vi.fn((_start: PointerDown) => ({
      move: () => undefined,
      end: () => undefined,
      cancel: () => undefined,
    }));
    const timeline = createTimeline({ plugins: [...editorPreset(), { name: 'box', pointerHandlers: [{ drag }] }] });
    const dom = createViewDom(createView(timeline));
    const root = document.createElement('div');
    const lane = document.createElement('div');
    lane.style.cssText = 'width: 400px; height: 100px';
    root.append(lane);
    document.body.replaceChildren(root);
    dom.trackLane(undefined, lane);
    dom.root(root);

    finger('pointerdown', lane, 150, 50);
    vi.advanceTimersByTime(250);

    expect(drag).not.toHaveBeenCalled();
  });
});

describe('a finger that rests on empty space of a lane while the Clock plays', () => {
  it('leaves the Clock playing when it then pans', async () => {
    fakeTimers();
    const { timeline, lane } = mountRegistered();
    timeline.commands.play();

    finger('pointerdown', lane, 150, 50);
    vi.advanceTimersByTime(250);
    finger('pointermove', lane, 110, 50);
    await nextFrame();

    expect(timeline.state.playing.get()).toBe(true);
  });
});
