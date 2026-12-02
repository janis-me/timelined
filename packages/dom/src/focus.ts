import type { View } from '@timelined/core';
import { type Cleanup, combine, listen } from './cleanup';
import type { Registry } from './registry';

/** The `focus` Command, as the focus Plugin brings it. The DOM package runs it only when a Plugin brings it. */
interface FocusCommand {
  focus: { id: string };
}

/** Keeps the focus of the browser on the element of the Item that has the Focus of the Timeline. */
export interface FocusFollower {
  /**
   * Moves the focus of the browser to the Item with the Focus, when it is on something else inside the root.
   * It stays where it is inside that Item, such as on an input, and anywhere outside the root.
   */
  follow(): void;
  /** For an Item element that unregisters. The browser drops the focus of a removed element to the body. */
  removed(element: HTMLElement): void;
  /** Follows the Focus of the Timeline and the focus of the browser inside `root`, until the cleanup runs. */
  listen(root: HTMLElement): Cleanup;
}

export function createFocusFollower(view: View, registry: Registry): FocusFollower {
  const { timeline } = view;
  let activeRoot: HTMLElement | null = null;
  // Whether the focus of the browser was on an Item element that unregistered, and went nowhere since.
  // The Item with the Focus then gets it back: it has a new element, or the Focus moved on to another Item.
  let lost = false;

  function follow(): void {
    const id = timeline.state.focus.get()?.id;
    const element = id === undefined ? undefined : registry.items.get(id)?.element;
    const active = document.activeElement;
    const nowhere = active === null || active === document.body;
    if (element && !element.contains(active) && (activeRoot?.contains(active) || (lost && nowhere))) {
      lost = false;
      element.focus();
    }
  }

  return {
    follow,
    removed(element) {
      if (activeRoot && element.contains(document.activeElement)) {
        lost = true;
      }
    },
    listen(root) {
      activeRoot = root;
      return combine([
        // The focus of the browser can arrive on an Item element by itself: with the Tab key, or with a press on it.
        listen(root, 'focusin', event => {
          lost = false;
          for (
            let element = event.target instanceof Element ? event.target : null;
            element && element !== root;
            element = element.parentElement
          ) {
            const id = registry.itemIds.get(element);
            // The Item can be gone while its element is still on the page for a moment.
            if (id !== undefined && timeline.getItem(id)) {
              // With the focus Plugin only, which moves the Focus.
              if ('focus' in timeline.commands) {
                timeline.run<FocusCommand>({ command: 'focus', args: { id } });
              }
              return;
            }
          }
        }),
        // A press outside the root says where the user went on, also when nothing there takes the focus.
        listen(
          root.ownerDocument,
          'pointerdown',
          event => {
            if (!(event.target instanceof Node && root.contains(event.target))) {
              lost = false;
            }
          },
          { capture: true },
        ),
        timeline.state.focus.subscribe(follow),
        () => {
          activeRoot = null;
          lost = false;
        },
      ]);
    },
  };
}
