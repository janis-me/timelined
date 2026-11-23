import type { View } from '@timelined/core';
import { type Cleanup, listen } from './cleanup';
import { CONTROLS, type Registry } from './registry';

/** Sends the keys that are pressed inside the root to the View. A key that a Binding handled is not left to the browser. */
export function listenForKeys(root: HTMLElement, view: View, registry: Registry): Cleanup {
  /** Apple devices have the Command key where others have Ctrl. Read here, so a test can set the platform. */
  const isApple = /Mac|iPhone|iPad/.test(navigator.platform);
  return listen(root, 'keydown', event => {
    // A key in a control of the app is typed into the control, unless the control is an Item element.
    const control = event.target instanceof Element ? event.target.closest(CONTROLS) : null;
    // With the other of the two keys held, the press is a shortcut of the system or the browser.
    const other = isApple ? event.ctrlKey : event.metaKey;
    if ((control && !registry.itemIds.has(control)) || other || event.isComposing) {
      return;
    }
    const handled = view.input({
      type: 'key',
      key: event.key,
      shift: event.shiftKey,
      alt: event.altKey,
      mod: isApple ? event.metaKey : event.ctrlKey,
      repeat: event.repeat,
    });
    if (handled) {
      event.preventDefault();
    }
  });
}
