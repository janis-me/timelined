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
/** The same for a finger or a pen, which is less exact. Past it, a press in a lane becomes a pan. */
const TOUCH_SLOP_PX = 6;
/** A finger that rests this long picks up what is under it: the press is offered as a drag. */
const HOLD_MS = 250;
/** A finger that moved further than this does not rest. */
const HOLD_SLOP_PX = 5;

/** What a drag that starts on each kind of Target does, as `data-drag` of the root says. No drag starts on empty space. */
const DRAG_OF: Partial<Record<Target['kind'], 'move' | 'resize' | 'seek'>> = {
  item: 'move',
  itemEdge: 'resize',
  ruler: 'seek',
};

/** A pan with the middle button, or with a finger. */
interface Pan {
  kind: 'pan';
  pointerId: number;
  buttonDown: number;
  /** The last place of the pointer. */
  x: number;
  y: number;
}

/** A drag that the View handles, from the press on. */
interface Drag {
  kind: 'drag';
  pointerId: number;
  buttonDown: number;
  hit: Hit;
  /** Where the pointer went down, which is where the drag starts. */
  down: MouseEvent;
  /** How far the pointer has to be from there for the drag to start. */
  startPx: number;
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

/**
 * A finger or a pen that is down in a lane or on the Ruler and has not said yet what it does. It becomes a pan when it
 * moves sideways and a drag when it rests. The browser may still take it, to scroll the page, and a lift makes it a
 * click.
 */
interface Press {
  kind: 'press';
  pointerId: number;
  buttonDown: number;
  hit: Hit;
  down: PointerEvent;
  /** The last place of the finger, which can be a little away from where it went down. */
  x: number;
  y: number;
  /** Runs when the finger rested long enough. */
  hold: ReturnType<typeof setTimeout> | undefined;
}

/** A finger of a pinch, with its last place and whether it is still down. */
interface Finger {
  pointerId: number;
  x: number;
  y: number;
  down: boolean;
}

/** Two fingers that zoom and pan. `pointerId` is the finger that went down first. */
interface Pinch {
  kind: 'pinch';
  pointerId: number;
  buttonDown: number;
  /** The element that the px of the fingers are counted from. */
  area: Element;
  /** The two fingers. */
  fingers: readonly [Finger, Finger];
  /** How far apart the fingers were when the second one went down. */
  distance: number;
  /** Whether one finger lifted. The other one then does nothing until it lifts too, so the View does not jump. */
  over: boolean;
}

/** What the pointer that is down does. `buttonDown` is the bit of its button. */
type Active = Pan | Drag | Press | Pinch;

/**
 * The clicks and the drags inside the root. One pointer is active at a time: a press while another one is down
 * starts nothing. The exception is a second finger next to one that has not picked anything up: the two pinch.
 */
export function listenForPointer(root: HTMLElement, view: View, registry: Registry, frame: InputFrame): Cleanup {
  let active: Active | null = null;
  /** Whether the active pointer is a finger or a pen. */
  let touch = false;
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

  /**
   * The root takes the events of a pointer, and not the element under it, which may leave the page during a drag. The
   * browser throws for a pointer that is not down, and the events then reach the root only from inside it.
   */
  const capture = (pointerId: number): void => {
    try {
      root.setPointerCapture(pointerId);
    } catch {
      // Without the capture the drag still runs.
    }
  };

  const start = (drag: Drag): boolean => {
    drag.started = view.input({
      type: 'dragStart',
      target: drag.hit.target,
      ...placeOf(drag, drag.down),
      ...keysOf(drag.down),
    });
    if (drag.started) {
      capture(drag.pointerId);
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
    if (ended?.kind === 'press') {
      clearTimeout(ended.hold);
    }
    if (ended?.kind === 'pinch') {
      if (!ended.over) {
        view.input({ type: 'pinchEnd' });
      }
      // A pinch ends here only without its fingers going up: on a missed release or when the root is taken away.
      for (const finger of ended.fingers) {
        releaseCapture(finger.pointerId);
      }
      return;
    }
    if (!ended || ended.kind === 'press' || (ended.kind === 'drag' && !ended.started)) {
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
    if (release) {
      releaseCapture(ended.pointerId);
    }
  }
  /** Not for a pointer that is gone, such as a finger that was lifted: the browser would throw. */
  function releaseCapture(pointerId: number): void {
    if (root.hasPointerCapture(pointerId)) {
      root.releasePointerCapture(pointerId);
    }
  }
  const endOf = (cancelled: boolean) => (event: PointerEvent) => {
    if (active?.kind === 'pinch') {
      liftPinch(active, event, cancelled);
    } else if (event.pointerId === active?.pointerId) {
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
      const isTouch = event.pointerType === 'touch' || event.pointerType === 'pen';
      const found = hitOf(registry, root, event.target);
      // A second finger, while the first one has not picked anything up, makes the two a pinch.
      if (found && isTouch && touch && (active?.kind === 'press' || active?.kind === 'pan')) {
        startPinch(active, event, found.area);
        return;
      }
      if (active || !found) {
        return;
      }
      const hit = isTouch ? hitOfTouch(found) : found;
      const { pointerId } = event;
      if (event.button === MIDDLE_BUTTON && hit.target.kind !== 'ruler') {
        // Some browsers start to scroll the page with the middle button.
        event.preventDefault();
        active = { kind: 'pan', pointerId, buttonDown: MIDDLE_BUTTON_DOWN, x: event.clientX, y: event.clientY };
        touch = false;
        // On the root, so the moves arrive when the pointer leaves it.
        capture(pointerId);
        root.setAttribute('data-drag', 'pan');
      } else if (event.button === MAIN_BUTTON) {
        active = pressOf(event, hit, isTouch);
        touch = isTouch;
      }
    }),
    listen(root, 'pointermove', event => {
      if (active?.kind === 'pinch') {
        // The release of a finger can be missed, as for a single pointer below.
        if (
          (event.buttons & active.buttonDown) === 0 &&
          active.fingers.some(other => other.pointerId === event.pointerId)
        ) {
          end({ cancelled: true, release: true });
        } else {
          movePinch(active, event);
        }
        return;
      }
      if (event.pointerId !== active?.pointerId) {
        return;
      }
      // The release can be missed, for example when the capture failed and it happened outside the root.
      if ((event.buttons & active.buttonDown) === 0) {
        end({ cancelled: true, release: true });
      } else if (active.kind === 'pan') {
        frame.pan(active.x - event.clientX);
        active.x = event.clientX;
        active.y = event.clientY;
      } else if (active.kind === 'press') {
        movePress(active, event);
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
    // A finger is captured by the element it went down on. When the root takes the capture, that element loses it, and
    // its event comes up to the root: only the capture of the root ends what the pointer does.
    listen(root, 'lostpointercapture', event => {
      if (event.target === root) {
        endOf(true)(event);
      }
    }),
    // Not passive, and here before a touch starts, as Safari ignores a listener that is added during one. Cancelling
    // the first `touchmove` is the only way to keep the browser from scrolling the page with a finger that pans or
    // drags: `touch-action` is read when the finger lands, before it is known what the finger does.
    listen(
      root,
      'touchmove',
      event => {
        if (active && touch && active.kind !== 'press' && event.cancelable) {
          event.preventDefault();
        }
      },
      { passive: false },
    ),
    // A finger that rests opens the context menu on some devices, which would take the pointer.
    listen(root, 'contextmenu', event => {
      if (active && touch) {
        event.preventDefault();
      }
    }),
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

  /**
   * What a finger hit. The edge of an Item that is not selected is the Item for a finger, so a swipe that starts on
   * an edge pans and resizes nothing: a finger resizes only what it selected before.
   */
  function hitOfTouch(hit: Hit): Hit {
    const { target } = hit;
    if (target.kind !== 'itemEdge' || view.timeline.state.selection.get().ids.includes(target.id)) {
      return hit;
    }
    return { ...hit, target: { kind: 'item', id: target.id } };
  }

  /** The drag of a press, which the View does not have yet. It starts `startPx` from where the pointer went down. */
  function dragOf(down: PointerEvent, hit: Hit, startPx: number): Drag {
    return {
      kind: 'drag',
      pointerId: down.pointerId,
      buttonDown: MAIN_BUTTON_DOWN,
      hit,
      down,
      startPx,
      started: false,
      moved: null,
      dropped: false,
      last: down,
      keys: keysOf(down),
    };
  }

  /** What a press of the main button starts, or `null` for nothing. */
  function pressOf(down: PointerEvent, hit: Hit, isTouch: boolean): Drag | Press | null {
    const { kind } = hit.target;
    const onEdge = kind === 'itemEdge';
    const seeks = kind === 'ruler' && registry.rulers.get(hit.area)?.seekOnDrag === true;
    // A finger drags an edge and seeks from the press on, as a mouse does. Everywhere else it can still pan.
    if (isTouch && !onEdge && !seeks) {
      const press: Press = {
        kind: 'press',
        pointerId: down.pointerId,
        buttonDown: MAIN_BUTTON_DOWN,
        hit,
        down,
        x: down.clientX,
        y: down.clientY,
        hold: undefined,
      };
      // Only an Item is picked up, as a mouse starts no drag on empty space either, and a rest on the Ruler is not a
      // seek. A drag that no handler takes would still count as a press, which pauses the Clock.
      if (kind === 'item') {
        press.hold = setTimeout(() => pickUp(press), HOLD_MS);
      }
      return press;
    }
    if (kind !== 'item' && !onEdge && !seeks) {
      return null;
    }
    const drag = dragOf(down, hit, isTouch ? TOUCH_SLOP_PX : DRAG_START_PX);
    // A drag on the Ruler starts with the press. A press on an Item can still be a click.
    return seeks && !start(drag) ? null : drag;
  }

  /**
   * The finger of a press rested: the press is offered as a drag. When no handler takes it, it can still be a pan.
   * The press is still the active one, as its timer is cleared when it ends or becomes something else.
   */
  function pickUp(press: Press): void {
    press.hold = undefined;
    const drag = dragOf(press.down, press.hit, 0);
    if (start(drag)) {
      active = drag;
    }
  }

  /** A move of a finger that has not said yet what it does. */
  function movePress(press: Press, event: PointerEvent): void {
    press.x = event.clientX;
    press.y = event.clientY;
    const dx = event.clientX - press.down.clientX;
    const dy = event.clientY - press.down.clientY;
    const distance = Math.hypot(dx, dy);
    if (distance > HOLD_SLOP_PX) {
      clearTimeout(press.hold);
    }
    // A move that is more up or down is left to the browser, which scrolls the page and cancels the pointer.
    if (distance > TOUCH_SLOP_PX && Math.abs(dx) > Math.abs(dy)) {
      active = {
        kind: 'pan',
        pointerId: press.pointerId,
        buttonDown: press.buttonDown,
        x: event.clientX,
        y: event.clientY,
      };
      capture(press.pointerId);
      root.setAttribute('data-drag', 'pan');
      // From where the finger went down, so the content is under the finger.
      frame.pan(press.down.clientX - event.clientX);
    }
  }

  /** A second finger went down next to one that pressed or panned: from here on the two zoom and pan. */
  function startPinch(first: Press | Pan, second: PointerEvent, area: Element): void {
    if (first.kind === 'press') {
      clearTimeout(first.hold);
    }
    const pinch: Pinch = {
      kind: 'pinch',
      pointerId: first.pointerId,
      buttonDown: first.buttonDown,
      area,
      fingers: [
        { pointerId: first.pointerId, x: first.x, y: first.y, down: true },
        { pointerId: second.pointerId, x: second.clientX, y: second.clientY, down: true },
      ],
      distance: 1,
      over: false,
    };
    pinch.distance = distanceOf(pinch);
    active = pinch;
    root.removeAttribute('data-drag');
    capture(first.pointerId);
    capture(second.pointerId);
    // The pinch counts from where the View is, so the pan of the first finger that waits for its frame goes first.
    frame.flush();
    view.input({ type: 'pinchStart', x: centerOf(pinch) });
  }

  /** The point between the fingers of a pinch, in px from the left edge of the lanes. */
  function centerOf({ fingers: [a, b], area }: Pinch): number {
    return (a.x + b.x) / 2 - area.getBoundingClientRect().left;
  }

  /** How far apart the fingers of a pinch are, and at least 1 px, as the scale divides by it. */
  function distanceOf({ fingers: [a, b] }: Pinch): number {
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  }

  function sendPinch(): void {
    if (active?.kind === 'pinch' && !active.over) {
      view.input({ type: 'pinchMove', x: centerOf(active), scale: distanceOf(active) / active.distance });
    }
  }

  /** A move of a finger of a pinch. Every other pointer does nothing while the pinch is on. */
  function movePinch(pinch: Pinch, event: PointerEvent): void {
    const finger = pinch.fingers.find(other => other.pointerId === event.pointerId);
    if (finger?.down) {
      finger.x = event.clientX;
      finger.y = event.clientY;
      frame.schedule(sendPinch);
    }
  }

  /** A finger of a pinch lifted, or the browser took it (`cancelled`). The pinch is over with the first one. */
  function liftPinch(pinch: Pinch, event: PointerEvent, cancelled: boolean): void {
    const finger = pinch.fingers.find(other => other.pointerId === event.pointerId);
    if (!finger?.down) {
      return;
    }
    if (!pinch.over) {
      // The release can be at another place than the last move. A cancel keeps the last move.
      if (!cancelled) {
        finger.x = event.clientX;
        finger.y = event.clientY;
      }
      sendPinch();
      pinch.over = true;
      view.input({ type: 'pinchEnd' });
    }
    finger.down = false;
    if (pinch.fingers.every(other => !other.down)) {
      active = null;
    }
  }

  /** Starts the drag of a press once the pointer is far enough from where it went down. */
  function startAfter(drag: Drag, event: MouseEvent): boolean {
    if (Math.hypot(event.clientX - drag.down.clientX, event.clientY - drag.down.clientY) < drag.startPx) {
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
