import type { View } from '@timelined/core';
import type { Registry } from './registry';

/** A lane counts as on screen up to this share of the height of what scrolls it, above and below the visible part. */
const ON_SCREEN_MARGIN = 0.5;

/** The closest element around `element` that scrolls its content up and down, or null when only the page does. */
function scrollParentOf(element: Element): Element | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/auto|scroll|overlay/.test(getComputedStyle(parent).overflowY)) {
      return parent === document.documentElement || parent === document.body ? null : parent;
    }
  }
  return null;
}

/** The lanes that `watchLanes` watches, which change as lanes register and unregister. */
export interface LaneWatcher {
  /** Watches a lane, and tells the View at once whether it is near the visible part of the page. */
  watch(element: Element, trackId: string | undefined): void;
  unwatch(element: Element): void;
  /** Stops watching, and tells the View that every registered lane is on screen. */
  stop(): void;
}

/**
 * Tells the View the width of the lanes, and for each lane whether it is near the visible part of the page. Starts
 * with every registered lane.
 */
export function watchLanes(root: HTMLElement, view: View, registry: Registry): LaneWatcher {
  const scrollParent = scrollParentOf(root);
  // Every lane is as wide as the content area, so each of them can report the width.
  // A lane that is hidden or not in the document has no width and is skipped.
  const sizes = new ResizeObserver(entries => {
    for (const entry of entries) {
      const width = entry.contentBoxSize[0]?.inlineSize;
      if (width) {
        view.setWidth(width);
      }
    }
  });
  const visibility = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        const lane = registry.lanes.get(entry.target);
        if (lane) {
          view.setTrackOnScreen(lane.trackId, entry.isIntersecting);
        }
      }
    },
    // The margin is counted from the root of the observer, so that has to be what scrolls the lanes.
    { root: scrollParent, rootMargin: `${ON_SCREEN_MARGIN * 100}% 0px` },
  );

  const watcher: LaneWatcher = {
    watch(element, trackId) {
      // Before the observer reports, so that a lane far down does not render its Items first.
      const { top, bottom } = element.getBoundingClientRect();
      const area = scrollParent?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
      const margin = (area.bottom - area.top) * ON_SCREEN_MARGIN;
      view.setTrackOnScreen(trackId, bottom >= area.top - margin && top <= area.bottom + margin);
      visibility.observe(element);
      sizes.observe(element);
    },
    unwatch(element) {
      visibility.unobserve(element);
      sizes.unobserve(element);
    },
    stop() {
      sizes.disconnect();
      visibility.disconnect();
      // Nothing watches the lanes any more, so none of them may stay without Items.
      for (const { trackId } of registry.lanes.values()) {
        view.setTrackOnScreen(trackId, true);
      }
    },
  };
  for (const [lane, { trackId }] of registry.lanes) {
    watcher.watch(lane, trackId);
  }
  return watcher;
}
