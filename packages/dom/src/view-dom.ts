import type { View } from '@timelined/core';
import { type Cleanup, register } from './cleanup';
import { createInputFrame } from './frame';
import { listenForPointer } from './pointer';
import { createRegistry } from './registry';
import { listenForWheel } from './wheel';
import { createWriter } from './writer';

/** The registration functions of one View. The adapter creates the elements, this object reads and writes them. */
export interface ViewDom {
  /** Receives input and starts everything. Until it registers, nothing listens and nothing is written. */
  root(element: HTMLElement): Cleanup;
  /** Holds the Items of one Track, inside a content element. Only input inside a lane reaches the Timeline. */
  trackLane(element: HTMLElement): Cleanup;
  item(id: string, element: HTMLElement): Cleanup;
  /**
   * An element around positioned elements: the Items of a lane, or the ticks of a Ruler.
   * A pan moves it, so the elements inside it are not written.
   */
  content(element: HTMLElement): Cleanup;
  /** An element of the Ruler that marks a time. */
  tick(time: number, element: HTMLElement): Cleanup;
}

export function createViewDom(view: View): ViewDom {
  const registry = createRegistry();
  const writer = createWriter(view, registry);
  let sizes: ResizeObserver | null = null;
  let activeRoot: { element: HTMLElement; stop: Cleanup } | null = null;

  function start(root: HTMLElement): Cleanup {
    const frame = createInputFrame(view);
    // Every lane is as wide as the content area, so each of them can report the width.
    // A lane that is hidden or not in the document has no width and is skipped.
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        const width = entry.contentBoxSize[0]?.inlineSize;
        if (width) {
          view.setWidth(width);
        }
      }
    });
    sizes = observer;
    for (const lane of registry.lanes.keys()) {
      observer.observe(lane);
    }
    const cleanups = [
      listenForPointer(root, view, registry, frame),
      listenForWheel(root, registry, frame),
      frame.stop,
      () => {
        observer.disconnect();
        sizes = null;
      },
      writer.start(),
    ];
    return () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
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

    trackLane(element) {
      sizes?.observe(element);
      return register(registry.lanes, element, {}, () => sizes?.unobserve(element));
    },

    item(id, element) {
      const replaced = registry.items.get(id);
      if (replaced && replaced.element !== element) {
        registry.itemIds.delete(replaced.element);
      }
      registry.itemIds.set(element, id);
      if (activeRoot) {
        writer.item(id, element);
      }
      return register(registry.items, id, { element }, () => registry.itemIds.delete(element));
    },

    content(element) {
      if (activeRoot) {
        writer.content(element);
      }
      return register(registry.contents, element, {});
    },

    tick(time, element) {
      if (activeRoot) {
        writer.tick(time, element);
      }
      return register(registry.ticks, element, { time });
    },
  };
}
