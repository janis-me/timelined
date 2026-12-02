import type { PointerModifiers, Target, View } from '@timelined/core';
import { createAutoScroll } from './auto-scroll';
import { type Cleanup, combine, listen } from './cleanup';
import type { InputFrame } from './frame';
import { isApple } from './platform';
import { type Hit, hitOf, type Registry, trackIndexAt, xOf } from './registry';

const MAIN_BUTTON = 0;
const MIDDLE_BUTTON = 1;
/** The bits of the buttons in `buttons`. */
const MAIN_BUTTON_DOWN = 1;
const MIDDLE_BUTTON_DOWN = 4;
/** A press on an Item becomes a drag once the pointer is this far from where it went down. */
const DRAG_START_PX = 4;

/** What a drag that starts on each kind of Target does, as `data-drag` of the root says. No drag starts on empty space. */
const DRAG_OF: Partial<Record<Target['kind'], 'move' | 'resize' | 'seek'>> = {
  item: 'move',
  itemEdge: 'resize',
  ruler: 'seek',
};

/** A pan with the middle button. */
interface Pan {
  kind: 'pan';
  pointerId: number;
  buttonDown: number;
  /** The last place of the pointer. */
  x: number;
}

/** A drag that the View handles, from the press on. */
interface Drag {
  kind: 'drag';
  pointerId: number;
  buttonDown: number;
  hit: Hit;
  /** Where the pointer went down, which is where the drag starts. */
  down: MouseEvent;
  /** Whether the View has the drag. Until then the press can still become a click. */
  started: boolean;
  /** The place of the pointer that the View has not seen yet. */
  moved: MouseEvent | null;
  /**
   * Whether the View ended the drag before the release, for example on Escape. The pointer stays active until the
   * release, so the click that follows it does nothing.
   */
  dropped: boolean;
  /** The last place of the pointer, sent again when a modifier key changes. */
  last: MouseEvent;
  /** The modifier keys that are held, from the last pointer or key event. */
  keys: PointerModifiers;
}

/** What the pointer that is down does. `buttonDown` is the bit of its button. */
type Active = Pan | Drag;

/**
 * The clicks and the drags inside the root. One pointer is active at a time: a press while another one is down
 * starts nothing.
 */
export function listenForPointer(root: HTMLElement, view: View, registry: Registry, frame: InputFrame): Cleanup {
  let active: Active | null = null;
  const apple = isApple();
  // Unlike the Mod of a key press (keys.ts), Ctrl counts also when it comes from AltGr: that exception is for keys that
  // type a character, and a pointer types none.
  const keysOf = (event: MouseEvent | KeyboardEvent): PointerModifiers => ({
    shift: event.shiftKey,
    alt: event.altKey,
    mod: apple ? event.metaKey : event.ctrlKey,
  });
  // The browser sends a click after a drag, which must not do anything more.
  let skipClick = false;
  let skipTimer: ReturnType<typeof setTimeout> | undefined;

  /** The place of a pointer for a drag: the px from the left edge of the lanes, and the Track it is over. */
  const placeOf = (drag: Drag, event: MouseEvent): { x: number; trackIndex: number | null } => ({
    x: xOf(drag.hit.area, event),
    trackIndex: trackIndexAt(registry, view, event.clientY),
  });

  const start = (drag: Drag): boolean => {
    drag.started = view.input({
      type: 'dragStart',
      target: drag.hit.target,
      ...placeOf(drag, drag.down),
      ...keysOf(drag.down),
    });
    if (drag.started) {
      // On the root and not on the element under the pointer, which may leave the page during the drag.
      root.setPointerCapture(drag.pointerId);
      // The captured pointer shows the cursor of the root, so the root says what the drag does.
      const kind = DRAG_OF[drag.hit.target.kind];
      if (kind) {
        root.setAttribute('data-drag', kind);
      }
    }
    return drag.started;
  };

  const autoScroll = createAutoScroll(view, () => {
    if (active?.kind !== 'drag' || !active.started || active.dropped) {
      return false;
    }
    active.moved = active.last;
    sendMove();
    return !active.dropped;
  });

  const sendMove = (): void => {
    if (active?.kind === 'drag' && active.moved) {
      const { moved } = active;
      active.moved = null;
      // The View has no drag after its Gesture was cancelled, for example with a key.
      if (!view.input({ type: 'dragMove', ...placeOf(active, moved), ...active.keys })) {
        active.dropped = true;
      }
    }
  };

  /**
   * Ends what the active pointer does. `release` releases the pointer capture, for an end without the pointer going
   * up: the root would keep the events of the pointer otherwise.
   */
  function end({ cancelled, release = false }: { cancelled: boolean; release?: boolean }): void {
    if (!cancelled) {
      sendMove();
    }
    const ended = active;
    active = null;
    autoScroll.stop();
    root.removeAttribute('data-drag');
    if (!ended || (ended.kind === 'drag' && !ended.started)) {
      return;
    }
    if (ended.kind === 'drag') {
      view.input({ type: 'dragEnd', cancelled });
      skipClick = true;
      // The click comes right after the release, if it comes at all.
      clearTimeout(skipTimer);
      skipTimer = setTimeout(() => {
        skipClick = false;
      });
    }
    // Not for a pointer that is gone, such as a finger that was lifted: the browser would throw.
    if (release && root.hasPointerCapture(ended.pointerId)) {
      root.releasePointerCapture(ended.pointerId);
    }
  }
  const endOf = (cancelled: boolean) => (event: PointerEvent) => {
    if (event.pointerId === active?.pointerId) {
      // The release can be at another place than the last move.
      if (!cancelled && active.kind === 'drag' && active.started && !active.dropped) {
        active.moved = event;
      }
      end({ cancelled });
    }
  };

  const stopListening = combine([
    listen(root, 'click', event => {
      if (skipClick) {
        skipClick = false;
        return;
      }
      const hit = hitOf(registry, root, event.target);
      if (hit) {
        view.input({
          type: 'click',
          target: hit.target,
          x: xOf(hit.area, event),
          ...keysOf(event),
        });
      }
    }),
    // An image or a link Item would start the drag and drop of the browser, which cancels the pointer.
    listen(root, 'dragstart', event => {
      const kind = hitOf(registry, root, event.target)?.target.kind;
      if (kind === 'item' || kind === 'itemEdge') {
        event.preventDefault();
      }
    }),
    listen(root, 'pointerdown', event => {
      const hit = hitOf(registry, root, event.target);
      if (active || !hit) {
        return;
      }
      const { pointerId } = event;
      const { kind } = hit.target;
      const onItem = kind === 'item' || kind === 'itemEdge';
      if (event.button === MIDDLE_BUTTON && kind !== 'ruler') {
        // Some browsers start to scroll the page with the middle button.
        event.preventDefault();
        active = { kind: 'pan', pointerId, buttonDown: MIDDLE_BUTTON_DOWN, x: event.clientX };
        // On the root, so the moves arrive when the pointer leaves it.
        root.setPointerCapture(pointerId);
        root.setAttribute('data-drag', 'pan');
      } else if (event.button === MAIN_BUTTON && (onItem || registry.rulers.get(hit.area)?.seekOnDrag)) {
        const drag: Drag = {
          kind: 'drag',
          pointerId,
          buttonDown: MAIN_BUTTON_DOWN,
          hit,
          down: event,
          started: false,
          moved: null,
          dropped: false,
          last: event,
          keys: keysOf(event),
        };
        // A drag on the Ruler starts with the press. A press on an Item can still be a click.
        if (onItem || start(drag)) {
          active = drag;
        }
      }
    }),
    listen(root, 'pointermove', event => {
      if (event.pointerId !== active?.pointerId) {
        return;
      }
      // The release can be missed, for example when the capture failed and it happened outside the root.
      if ((event.buttons & active.buttonDown) === 0) {
        end({ cancelled: true, release: true });
      } else if (active.kind === 'pan') {
        frame.pan(active.x - event.clientX);
        active.x = event.clientX;
      } else if (!active.dropped && (active.started || startAfter(active, event))) {
        active.moved = event;
        active.last = event;
        active.keys = keysOf(event);
        frame.schedule(sendMove);
        autoScroll.follow(xOf(active.hit.area, event), active.hit.area.getBoundingClientRect().width);
      }
    }),
    listen(root, 'pointerup', endOf(false)),
    listen(root, 'pointercancel', endOf(true)),
    listen(root, 'lostpointercapture', endOf(true)),
    // A modifier key changes a drag also while the pointer stands still, as Mod turns snapping off.
    ...(['keydown', 'keyup'] as const).map(type =>
      listen(root.ownerDocument, type, event => {
        const keys = keysOf(event);
        const changed =
          active?.kind === 'drag' &&
          (keys.shift !== active.keys.shift || keys.alt !== active.keys.alt || keys.mod !== active.keys.mod);
        if (active?.kind === 'drag' && active.started && !active.dropped && changed) {
          active.keys = keys;
          active.moved = active.last;
          frame.schedule(sendMove);
        }
      }),
    ),
  ]);

  /** Starts the drag of a press once the pointer is far enough from where it went down. */
  function startAfter(drag: Drag, event: MouseEvent): boolean {
    if (Math.hypot(event.clientX - drag.down.clientX, event.clientY - drag.down.clientY) < DRAG_START_PX) {
      return false;
    }
    if (!start(drag)) {
      active = null;
    }
    return drag.started;
  }

  return () => {
    stopListening();
    end({ cancelled: true, release: true });
  };
}
