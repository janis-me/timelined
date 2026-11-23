import type { View } from '@timelined/core';
import type { Registry } from './registry';

/** A lane counts as on screen up to this share of the height of the window above and below it. */
const ON_SCREEN_MARGIN = 0.5;

/** Tells the View the width of the lanes, and for each lane whether it is near the visible part of the page. */
export interface LaneWatcher {
  watch(element: Element, trackId: string | undefined): void;
  unwatch(element: Element): void;
  stop(): void;
}

export function watchLanes(view: View, registry: Registry): LaneWatcher {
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
    { rootMargin: `${ON_SCREEN_MARGIN * 100}% 0px` },
  );

  const watcher: LaneWatcher = {
    watch(element, trackId) {
      // Before the observer reports, so that a lane far down the page does not render its Items first.
      const { top, bottom } = element.getBoundingClientRect();
      const margin = window.innerHeight * ON_SCREEN_MARGIN;
      view.setTrackOnScreen(trackId, bottom >= -margin && top <= window.innerHeight + margin);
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
