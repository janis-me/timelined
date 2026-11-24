import type { View } from '@timelined/core';
import type { Cleanup } from './cleanup';
import type { Registry } from './registry';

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

function setStyle(element: HTMLElement, name: 'transform' | 'width', value: string): void {
  if (element.style[name] !== value) {
    element.style[name] = value;
  }
}

/** Writes the state of the View and its Timeline to the registered elements. */
export interface Writer {
  item(id: string, element: HTMLElement): void;
  tick(time: number, element: HTMLElement): void;
  content(element: HTMLElement): void;
  /** Writes every registered element now, and again when what it shows changes. */
  start(): Cleanup;
}

export function createWriter(view: View, registry: Registry): Writer {
  const { timeline } = view;

  function writeState(id: string, element: HTMLElement): void {
    const selected = timeline.state.selection.get().ids.includes(id);
    setAttribute(element, 'data-selected', selected ? '' : null);
    setAttribute(element, 'aria-selected', String(selected));
  }

  function writeGeometry(id: string, element: HTMLElement): void {
    const item = timeline.getItem(id);
    if (item) {
      const { x, width } = view.geometry(item);
      setStyle(element, 'transform', `translateX(${x}px)`);
      if (item.duration !== undefined) {
        setStyle(element, 'width', `${width}px`);
      }
    }
  }

  function writeTick(time: number, element: HTMLElement): void {
    setStyle(element, 'transform', `translateX(${view.timeToLayoutPx(time)}px)`);
  }

  function writeOffset(element: HTMLElement): void {
    setStyle(element, 'transform', `translateX(${view.state.offset.get()}px)`);
  }

  const forItems = (write: (id: string, element: HTMLElement) => void) => (): void => {
    for (const [id, { element }] of registry.items) {
      write(id, element);
    }
  };
  const writeTicks = (): void => {
    for (const [element, { time }] of registry.ticks) {
      writeTick(time, element);
    }
  };

  const writeOffsets = (): void => {
    for (const element of registry.contents.keys()) {
      writeOffset(element);
    }
  };

  return {
    item(id, element) {
      writeState(id, element);
      writeGeometry(id, element);
    },
    tick: writeTick,
    content: writeOffset,
    start() {
      const subscriptions = [
        timeline.state.selection.subscribe(forItems(writeState)),
        timeline.state.items.subscribe(forItems(writeGeometry)),
        view.state.layout.subscribe(forItems(writeGeometry)),
        view.state.layout.subscribe(writeTicks),
        view.state.offset.subscribe(writeOffsets),
      ];
      forItems(writeState)();
      forItems(writeGeometry)();
      writeTicks();
      writeOffsets();
      return () => {
        for (const unsubscribe of subscriptions) {
          unsubscribe();
        }
      };
    },
  };
}
