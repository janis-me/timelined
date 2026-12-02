import type { View } from '@timelined/core';
import { writeAnnouncements } from './announcer';
import { type Cleanup, combine, register } from './cleanup';
import { createFocusFollower } from './focus';
import { createInputFrame } from './frame';
import { type KeyListener, listenForKeys } from './keys';
import { type LaneWatcher, watchLanes } from './lanes';
import { endKeyModeOnLeave } from './leave';
import { listenForNavigator } from './navigator';
import { listenForPointer } from './pointer';
import { createRegistry, firstItem } from './registry';
import { listenForWheel } from './wheel';
import { createWriter, writeRoot } from './writer';

/**
 * The registration functions of one View. The adapter creates the elements, this object reads and writes them. Each
 * function returns the cleanup that removes its registration. A later registration of the same element, or of the same
 * id for an Item, replaces it, as any later `root` and `keys` do, and the cleanup of the replaced one then does nothing.
 */
export interface ViewDom {
  /**
   * Receives input and starts everything. Until it registers, nothing listens and nothing is written. While a pointer
   * drag runs it has `data-drag`: `move`, `resize`, `seek` or `pan`. It has `aria-multiselectable` while a Plugin
   * brings the select Command. A drag within 40 px of the left or right edge of
   * the lanes pans the View, faster closer to the edge, as far as its pan bounds.
   */
  root(element: HTMLElement): Cleanup;
  /**
   * Holds the Items of one Track, inside a content element. Only input inside a lane reaches the Timeline.
   * One lane per Track: the View is told whether the lane is near the visible part of the page.
   * `undefined` is the lane of a Timeline without Tracks.
   */
  trackLane(trackId: string | undefined, element: HTMLElement): Cleanup;
  /**
   * The element of an Item, inside the content element of its lane. It gets the place of the Item as `transform`, the
   * width of a Span as `width`, and its state as `data-selected`, `data-focused`, `data-dragging`, `data-removed`,
   * `data-overlap` and `tabindex`, with the attributes that the Plugins give it (`itemAttributes`). A press on it can
   * start a drag.
   */
  item(id: string, element: HTMLElement): Cleanup;
  /**
   * The time scale. A click on it moves the Clock to the time under the pointer, and so does a drag with the main
   * button, from the press on. `seekOnDrag: false` leaves only the click. It has `data-seekable` while a Plugin brings
   * the `seek` Command.
   */
  ruler(element: HTMLElement, options?: { seekOnDrag?: boolean | undefined }): Cleanup;
  /**
   * The line at the current time. It is outside every content element, so its place is measured from the left edge
   * of the Viewport, and it is marked with `data-hidden` when its time is not visible.
   */
  playhead(element: HTMLElement): Cleanup;
  /**
   * An element around positioned elements: the Items of a lane, or the ticks of a Ruler.
   * A pan moves it, so the elements inside it are not written.
   */
  content(element: HTMLElement): Cleanup;
  /** An element of the Ruler that marks a time. */
  tick(time: number, element: HTMLElement): Cleanup;
  /**
   * An element inside an Item at its start or end. A drag on it resizes the selected Items at that edge, and a click on
   * it is a click on the Item. Outside an Item it is nothing of its own.
   */
  resizeHandle(edge: 'start' | 'end', element: HTMLElement): Cleanup;
  /**
   * The line at the time that the change of the Preview snapped to (`preview.snap`), as a drag of the snapping Plugin
   * gives it. Like the Playhead it is outside every content element, and it is marked with `data-hidden` while there is
   * no snap. `data-source` is the key of the snap source that it snapped to, such
   * as `grid`, so CSS can style or hide the guide for each source.
   */
  snapGuide(element: HTMLElement): Cleanup;
  /**
   * The horizontal scrollbar of the View: a track and the thumb inside it. The thumb gets the part of the extent
   * (`view.state.extent`) that the View shows, as `width` and `transform` in percent of the track, and `data-hidden`
   * before the width is measured, and the track `aria-valuenow`: how far the View is through the extent, in percent.
   * A drag of the thumb pans the View, a press beside it centers the View there, and keys pan with the focus on the
   * track: the arrow keys, Page Up, Page Down, Home and End.
   */
  navigator(element: HTMLElement, thumb: HTMLElement): Cleanup;
  /**
   * A live region, `role="status"` with `aria-live="polite"`, for what screen readers announce while keys edit Items.
   * It should be on the page from the start and empty: a region that appears with its text is often not announced.
   */
  announcer(element: HTMLElement): Cleanup;
  /**
   * Without a key target, keys reach the Timeline while it is in use: from a press or the focus of the browser
   * inside the root until a press or the focus outside it. A key target makes keys work without that: every key
   * that reaches it counts, so an element around the root gives keys to a part of the page, and the document
   * to all of it. When several Timelines share a key target, the one that was used last gets the key.
   *
   * In both cases a key is left alone when it is pressed in a control, such as an input or a button, or when it
   * was pressed outside the root and another listener cancelled it.
   */
  keys(target: HTMLElement | Document): Cleanup;
}

/**
 * Connects a View to the elements that an adapter registers. Until a root registers, nothing listens and nothing is
 * written.
 */
export function createViewDom(view: View): ViewDom {
  const registry = createRegistry();
  const writer = createWriter(view, registry);
  const focus = createFocusFollower(view, registry);
  let lanes: LaneWatcher | null = null;
  let keys: KeyListener | null = null;
  let keyTarget: { target: HTMLElement | Document } | null = null;
  let activeRoot: { stop: Cleanup } | null = null;

  /** Starts the input of the Navigators that registered before the root, and stops all of them with it. */
  function listenForNavigators(): Cleanup {
    for (const [element, registration] of registry.navigators) {
      registration.stop ??= listenForNavigator(element, registration.thumb, view);
    }
    return () => {
      for (const registration of registry.navigators.values()) {
        registration.stop?.();
        registration.stop = null;
      }
    };
  }

  function start(root: HTMLElement): Cleanup {
    const frame = createInputFrame(view);
    const watcher = watchLanes(root, view, registry);
    lanes = watcher;
    const keyListener = listenForKeys(root, view, registry, keyTarget?.target ?? null);
    keys = keyListener;
    return combine([
      listenForPointer(root, view, registry, frame),
      listenForWheel(root, registry, frame),
      endKeyModeOnLeave(root, view),
      writeAnnouncements(view.timeline, registry.announcers),
      writeRoot(root, view.timeline),
      () => {
        keyListener.stop();
        keys = null;
      },
      frame.stop,
      () => {
        watcher.stop();
        lanes = null;
      },
      listenForNavigators(),
      writer.start(),
      // After the writer, so the element that gets the focus of the browser is a stop of the Tab key by then.
      focus.listen(root),
    ]);
  }

  return {
    root(element) {
      activeRoot?.stop();
      const registration = { stop: start(element) };
      activeRoot = registration;
      return () => {
        // The cleanup of a replaced root does nothing: the replacement already stopped it.
        if (activeRoot === registration) {
          registration.stop();
          activeRoot = null;
        }
      };
    },

    trackLane(trackId, element) {
      const cleanup = register(registry.lanes, element, { trackId }, () => {
        lanes?.unwatch(element);
        view.setTrackOnScreen(trackId, true);
      });
      lanes?.watch(element, trackId);
      return cleanup;
    },

    item(id, element) {
      const replaced = registry.items.get(id);
      if (replaced && replaced.element !== element) {
        registry.itemIds.delete(replaced.element);
      }
      registry.itemIds.set(element, id);
      // A Map keeps the place of a key that is set again, so only the first Item, or a new element of it, changes it.
      if (registry.first === null || registry.first?.id === id) {
        registry.first = undefined;
      }
      const cleanup = register(registry.items, id, { element }, () => {
        registry.itemIds.delete(element);
        if (registry.first?.id === id) {
          registry.first = undefined;
        }
        focus.removed(element);
        // Without a Focus the first Item is the stop of the Tab key, and that was perhaps this one.
        const first = firstItem(registry);
        if (activeRoot && first && !view.timeline.state.focus.get()) {
          writer.item(first.id, first.element);
        }
      });
      if (activeRoot) {
        writer.item(id, element);
        focus.follow();
      }
      return cleanup;
    },

    ruler(element, options) {
      // A Ruler that is no longer registered seeks no more, so its cursor says so.
      const cleanup = register(registry.rulers, element, { seekOnDrag: options?.seekOnDrag ?? true }, () =>
        element.removeAttribute('data-seekable'),
      );
      if (activeRoot) {
        writer.rulers();
      }
      return cleanup;
    },

    playhead(element) {
      const cleanup = register(registry.playheads, element, {});
      if (activeRoot) {
        writer.playheads();
      }
      return cleanup;
    },

    content(element) {
      if (activeRoot) {
        writer.content(element);
      }
      return register(registry.contents, element, {});
    },

    keys(target) {
      const registration = { target };
      keyTarget = registration;
      keys?.setTarget(target);
      return () => {
        if (keyTarget === registration) {
          keyTarget = null;
          keys?.setTarget(null);
        }
      };
    },

    announcer(element) {
      return register(registry.announcers, element, {});
    },

    navigator(element, thumb) {
      // A later registration of the track replaces the input of the earlier one.
      registry.navigators.get(element)?.stop?.();
      // Its input runs while the root is registered, as all input does.
      const registration = { thumb, stop: activeRoot ? listenForNavigator(element, thumb, view) : null };
      const cleanup = register(registry.navigators, element, registration, () => registration.stop?.());
      if (activeRoot) {
        writer.navigators();
      }
      return cleanup;
    },

    snapGuide(element) {
      const cleanup = register(registry.snapGuides, element, {});
      if (activeRoot) {
        writer.snapGuides();
      }
      return cleanup;
    },

    resizeHandle(edge, element) {
      return register(registry.resizeHandles, element, { edge });
    },

    tick(time, element) {
      if (activeRoot) {
        writer.tick(time, element);
      }
      return register(registry.ticks, element, { time });
    },
  };
}
