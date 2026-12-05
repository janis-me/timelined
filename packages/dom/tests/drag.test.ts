import { createTimeline, createView } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';
import { mountRegistered } from './fixtures/mount';

const MAIN = { button: 0, buttons: 1 };

/** `x` and `y` are in px from the left and top edge of the element. Without `init`, the main button is down. */
function pointer(type: string, element: HTMLElement, x: number, y = 5, init: PointerEventInit = MAIN): PointerEvent {
  const box = element.getBoundingClientRect();
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    pointerType: 'mouse',
    clientX: box.left + x,
    clientY: box.top + y,
    ...init,
  });
  element.dispatchEvent(event);
  return event;
}

function nextFrame(): Promise<void> {
  return new Promise(resolve => {
    requestAnimationFrame(() => resolve());
  });
}

/** The Item `a` is at 0 px and 100 px wide, at 0.1 px per ms. The press is 10 px into it. */
function pressOnA() {
  const fixture = mountRegistered();
  pointer('pointerdown', fixture.a, 10);
  return fixture;
}

describe('a press of the main button on an Item', () => {
  it('moves the Item with the pointer once the pointer moved 4 px', async () => {
    const { lane, a } = pressOnA();

    pointer('pointermove', lane, 60);
    await nextFrame();

    expect(a.style.transform).toBe('translateX(50px)');
  });

  it('moves nothing while the pointer moved less than 4 px', async () => {
    const { timeline, lane } = pressOnA();

    pointer('pointermove', lane, 13);
    await nextFrame();

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('follows the last position of the pointer in a frame', async () => {
    const { lane, a } = pressOnA();

    pointer('pointermove', lane, 30);
    pointer('pointermove', lane, 80);
    await nextFrame();

    expect(a.style.transform).toBe('translateX(70px)');
  });

  it('captures the pointer on the root when the drag starts', () => {
    const { root, lane } = pressOnA();
    const capture = vi.spyOn(root, 'setPointerCapture');

    pointer('pointermove', lane, 60);

    expect(capture).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('marks the Item with data-dragging during the drag', async () => {
    const { lane, a, b } = pressOnA();

    pointer('pointermove', lane, 60);
    await nextFrame();

    expect([a.hasAttribute('data-dragging'), b.hasAttribute('data-dragging')]).toEqual([true, false]);
  });

  it('moves the Item in one Transaction when the button is released', () => {
    const { timeline, lane, a } = pressOnA();
    const transactions = vi.fn();
    timeline.on('transaction', transactions);
    pointer('pointermove', lane, 60);

    pointer('pointerup', lane, 60, 5, { button: 0, buttons: 0 });

    expect([timeline.getItem('a')?.start, transactions.mock.calls.length]).toEqual([500, 1]);
    expect([a.style.transform, a.hasAttribute('data-dragging')]).toEqual(['translateX(50px)', false]);
  });

  it('commits the place where the button was released, also when no move reported it', () => {
    const { timeline, lane } = pressOnA();
    pointer('pointermove', lane, 60);

    pointer('pointerup', lane, 100, 5, { button: 0, buttons: 0 });

    expect(timeline.getItem('a')?.start).toBe(900);
  });

  it('puts the Item back and commits nothing when the pointer is cancelled', async () => {
    const { timeline, lane, a } = pressOnA();
    pointer('pointermove', lane, 60);
    await nextFrame();

    pointer('pointercancel', lane, 60);

    expect([a.style.transform, timeline.getItem('a')?.start]).toEqual(['translateX(0px)', 0]);
  });

  it('puts the Item back when Escape is pressed, and a later move of the pointer does nothing', async () => {
    const { lane, a } = pressOnA();
    pointer('pointermove', lane, 60);
    await nextFrame();

    a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    pointer('pointermove', lane, 90);
    await nextFrame();

    expect(a.style.transform).toBe('translateX(0px)');
  });

  it('does not let the click after the release do anything when Escape ended the drag before', async () => {
    const { timeline, lane, a } = pressOnA();
    pointer('pointermove', lane, 60);
    await nextFrame();
    a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    pointer('pointermove', lane, 90);
    await nextFrame();
    await new Promise(resolve => setTimeout(resolve, 10));

    pointer('pointerup', lane, 300, 50, { button: 0, buttons: 0 });
    lane.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });

  it('does not select anything else with the click that follows the drag', () => {
    const { timeline, lane } = pressOnA();
    pointer('pointermove', lane, 60);
    pointer('pointerup', lane, 60, 5, { button: 0, buttons: 0 });

    lane.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(timeline.state.selection.get().ids).toEqual(['a']);
  });

  it('still lets a click select after a press that did not become a drag', () => {
    const { timeline, a, b } = pressOnA();
    pointer('pointerup', a, 10, 5, { button: 0, buttons: 0 });

    b.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(timeline.state.selection.get().ids).toEqual(['b']);
  });

  it('ends without a change when the button was released where no event reported it', async () => {
    const { timeline, lane } = pressOnA();
    pointer('pointermove', lane, 60);
    await nextFrame();

    pointer('pointermove', lane, 90, 5, { button: -1, buttons: 0 });

    expect([timeline.state.preview.get(), timeline.getItem('a')?.start]).toEqual([null, 0]);
  });
});

describe('a press on the empty part of a lane', () => {
  it('starts no drag', async () => {
    const { timeline, lane } = mountRegistered();

    pointer('pointerdown', lane, 150, 50);
    pointer('pointermove', lane, 250, 50);
    await nextFrame();

    expect(timeline.state.preview.get()).toBeNull();
  });
});

describe('a press on an Item that cannot move', () => {
  it('asks the View to start a drag once, at the first move of 4 px, however far the pointer moves on', () => {
    const { timeline, view, lane, a } = mountRegistered();
    timeline.transact(tx => tx.updateItem('a', { options: { movable: false } }));
    const input = vi.spyOn(view, 'input');
    pointer('pointerdown', a, 10);

    pointer('pointermove', lane, 60);
    pointer('pointermove', lane, 90);

    expect(input.mock.calls.filter(([event]) => event.type === 'dragStart').length).toBe(1);
  });
});

describe('a drag across lanes', () => {
  /** The lanes of the Tracks `t1` and `t2`, and below them a lane for each of `otherTrackIds`, which the Timeline does not have. */
  function mountTwoLanes(otherTrackIds: string[] = []) {
    const timeline = createTimeline({
      plugins: editorPreset(),
      defaultTracks: [{ id: 't1' }, { id: 't2' }],
      defaultItems: [{ id: 'a', trackId: 't1', start: 0, duration: 1000 }],
    });
    const dom = createViewDom(createView(timeline));
    const root = document.createElement('div');
    const lanes = ['t1', 't2', ...otherTrackIds].map(trackId => {
      const lane = document.createElement('div');
      lane.style.cssText = 'position: relative; width: 400px; height: 50px';
      root.append(lane);
      dom.trackLane(trackId, lane);
      return lane;
    });
    const a = document.createElement('div');
    a.style.cssText = 'position: absolute; left: 0; height: 20px';
    lanes[0]?.append(a);
    document.body.replaceChildren(root);
    dom.item('a', a);
    dom.root(root);
    return { timeline, a, second: lanes[1] as HTMLElement, third: lanes[2] as HTMLElement };
  }

  it('moves the Item to the Track of the lane under the pointer', () => {
    const { timeline, a, second } = mountTwoLanes();
    pointer('pointerdown', a, 10);
    pointer('pointermove', second, 10, 25);

    pointer('pointerup', second, 10, 25, { button: 0, buttons: 0 });

    expect(timeline.getItem('a')).toEqual({ id: 'a', trackId: 't2', start: 0, duration: 1000 });
  });

  it('keeps the Track of the last lane when the pointer is over a lane of a Track that the Timeline does not show', async () => {
    const { timeline, a, second, third } = mountTwoLanes(['gone']);
    pointer('pointerdown', a, 10);
    pointer('pointermove', second, 10, 25);
    await nextFrame();
    pointer('pointermove', third, 10, 25);

    pointer('pointerup', third, 10, 25, { button: 0, buttons: 0 });

    expect(timeline.getItem('a')).toEqual({ id: 'a', trackId: 't2', start: 0, duration: 1000 });
  });
});

describe('the drag and drop of the browser', () => {
  it('does not start from an image inside an Item, so the Item can be dragged', () => {
    const { a } = mountRegistered();
    const image = document.createElement('img');
    a.append(image);
    const event = new DragEvent('dragstart', { bubbles: true, cancelable: true });

    image.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('still starts from a link inside an Item, which is a control of the app', () => {
    const { a } = mountRegistered();
    const link = Object.assign(document.createElement('a'), { href: '#clip' });
    a.append(link);
    const event = new DragEvent('dragstart', { bubbles: true, cancelable: true });

    link.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });

  it('does not start from selected text inside an Item, where the event is on the Text node', () => {
    const { a } = mountRegistered();
    const text = document.createTextNode('Clip');
    a.append(text);
    const event = new DragEvent('dragstart', { bubbles: true, cancelable: true });

    text.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('still starts from selected text in a lane outside every Item, where the event is on the Text node', () => {
    const { content } = mountRegistered();
    const text = document.createTextNode('Drop clips here');
    content.append(text);
    const event = new DragEvent('dragstart', { bubbles: true, cancelable: true });

    text.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });
});
