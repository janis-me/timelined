import type { View } from '@timelined/core';
import { type Cleanup, listen } from './cleanup';
import { CONTROLS, type Registry } from './registry';

/** Apple devices have the Command key where others have Ctrl. */
const IS_APPLE = /Mac|iPhone|iPad/.test(navigator.platform);

/** Sends the keys that are pressed inside the root to the View. A key that a Binding handled is not left to the browser. */
export function listenForKeys(root: HTMLElement, view: View, registry: Registry): Cleanup {
  return listen(root, 'keydown', event => {
    // A key in a control of the app is typed into the control, unless the control is an Item element.
    const control = event.target instanceof Element ? event.target.closest(CONTROLS) : null;
    if (control && !registry.itemIds.has(control)) {
      return;
    }
    const handled = view.input({
      type: 'key',
      key: event.key,
      shift: event.shiftKey,
      alt: event.altKey,
      mod: IS_APPLE ? event.metaKey : event.ctrlKey,
      repeat: event.repeat,
    });
    if (handled) {
      event.preventDefault();
    }
  });
}
