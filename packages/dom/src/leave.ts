import type { View } from '@timelined/core';
import { type Cleanup, listen } from './cleanup';

/**
 * Ends a Preview that claims a Key mode, such as a grab, when the user turns to something else: Tab inside the root,
 * the window or the page losing the focus, or a press of a pointer, as hello-pangea/dnd does. Tab still moves the
 * focus of the browser on. A Preview without a mode, as of a drag, stays.
 */
export function endKeyModeOnLeave(root: HTMLElement, view: View): Cleanup {
  const { timeline } = view;
  const page = root.ownerDocument;
  const end = (): void => {
    if (timeline.state.preview.get()?.mode) {
      timeline.setPreview(null);
    }
  };
  const window = page.defaultView;
  const cleanups = [
    listen(root, 'keydown', event => {
      if (event.key === 'Tab') {
        end();
      }
    }),
    // In the capture phase, so that a listener that stops the event does not hide the press.
    listen(page, 'pointerdown', end, { capture: true }),
  ];
  const onVisibility = (): void => {
    if (page.visibilityState === 'hidden') {
      end();
    }
  };
  // Not through listen: neither event is in the event map of an element.
  page.addEventListener('visibilitychange', onVisibility);
  window?.addEventListener('blur', end);
  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
    page.removeEventListener('visibilitychange', onVisibility);
    window?.removeEventListener('blur', end);
  };
}
