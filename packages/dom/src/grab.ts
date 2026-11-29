import { grabMode, type View } from '@timelined/core';
import { type Cleanup, listen } from './cleanup';

/**
 * Cancels a grab of keys when the user turns to something else: Tab inside the root, the window or the page losing the
 * focus, or a press of a pointer, as hello-pangea/dnd does. Tab still moves the focus of the browser on.
 */
export function cancelGrabOnLeave(root: HTMLElement, view: View): Cleanup {
  const { timeline } = view;
  const page = root.ownerDocument;
  const cancel = (): void => {
    if (grabMode.active({ timeline, view }) && 'cancel' in timeline.commands) {
      timeline.commands.cancel();
    }
  };
  const window = page.defaultView;
  const cleanups = [
    listen(root, 'keydown', event => {
      if (event.key === 'Tab') {
        cancel();
      }
    }),
    // In the capture phase, so that a listener that stops the event does not hide the press.
    listen(page, 'pointerdown', cancel, { capture: true }),
  ];
  const onVisibility = (): void => {
    if (page.visibilityState === 'hidden') {
      cancel();
    }
  };
  // Not through listen: neither event is in the event map of an element.
  page.addEventListener('visibilitychange', onVisibility);
  window?.addEventListener('blur', cancel);
  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
    page.removeEventListener('visibilitychange', onVisibility);
    window?.removeEventListener('blur', cancel);
  };
}
