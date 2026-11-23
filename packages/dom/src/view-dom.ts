import type { Selection, Target, View } from '@timelined/core';

export type Cleanup = () => void;

/** The registration functions of one View. The adapter creates the elements, this object reads and writes them. */
export interface ViewDom {
  /** Receives input and starts everything. Until it registers, nothing listens and nothing is written. */
  root(element: HTMLElement): Cleanup;
  item(id: string, element: HTMLElement): Cleanup;
}

/** A press that moves further than this before it is released is not a click. */
const CLICK_DISTANCE_PX = 4;

function setAttribute(element: HTMLElement, name: string, value: string | null): void {
  if (element.getAttribute(name) === value) {
    return;
  }
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

function writeItem(element: HTMLElement, id: string, selection: Selection): void {
  const selected = selection.ids.includes(id);
  setAttribute(element, 'data-selected', selected ? '' : null);
  setAttribute(element, 'aria-selected', String(selected));
}

export function createViewDom(view: View): ViewDom {
  const { selection } = view.timeline.state;
  const items = new Map<string, { element: HTMLElement }>();
  const itemIds = new WeakMap<Element, string>();
  let activeRoot: { element: HTMLElement; stop: Cleanup } | null = null;

  function targetOf(root: HTMLElement, node: EventTarget | null): Target {
    for (
      let element = node instanceof Element ? node : null;
      element && element !== root;
      element = element.parentElement
    ) {
      const id = itemIds.get(element);
      if (id !== undefined) {
        return { kind: 'item', id };
      }
    }
    return { kind: 'empty' };
  }

  function start(root: HTMLElement): Cleanup {
    // Where the pointer went down. The browser also fires `click` after a press that moved, so the distance decides.
    let press: { x: number; y: number } | null = null;
    const onPointerDown = (event: PointerEvent): void => {
      press = { x: event.clientX, y: event.clientY };
    };
    const onClick = (event: MouseEvent): void => {
      const moved = press ? Math.hypot(event.clientX - press.x, event.clientY - press.y) : 0;
      press = null;
      // `detail` is 0 for a click that no pointer made: a key, a script or assistive technology.
      if (event.detail !== 0 && moved > CLICK_DISTANCE_PX) {
        return;
      }
      view.input({ type: 'click', target: targetOf(root, event.target) });
    };
    root.addEventListener('pointerdown', onPointerDown);
    root.addEventListener('click', onClick);

    const writeAll = (current: Selection): void => {
      for (const [id, { element }] of items) {
        writeItem(element, id, current);
      }
    };
    const subscription = selection.subscribe(writeAll);
    writeAll(selection.get());

    return () => {
      root.removeEventListener('pointerdown', onPointerDown);
      root.removeEventListener('click', onClick);
      subscription.unsubscribe();
    };
  }

  return {
    root(element) {
      activeRoot?.stop();
      const registration = { element, stop: start(element) };
      activeRoot = registration;
      return () => {
        // The cleanup of a replaced root does nothing: the replacement already stopped it.
        if (activeRoot === registration) {
          registration.stop();
          activeRoot = null;
        }
      };
    },

    item(id, element) {
      const replaced = items.get(id);
      if (replaced && replaced.element !== element) {
        itemIds.delete(replaced.element);
      }
      // One object per call, so a cleanup only removes the registration it made.
      const registration = { element };
      items.set(id, registration);
      itemIds.set(element, id);
      if (activeRoot) {
        writeItem(element, id, selection.get());
      }
      return () => {
        if (items.get(id) === registration) {
          items.delete(id);
          itemIds.delete(element);
        }
      };
    },
  };
}
