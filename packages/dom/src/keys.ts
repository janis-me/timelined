import type { View } from '@timelined/core';
import { combine, listen } from './cleanup';
import { isApple } from './platform';
import { CONTROLS, type Registry } from './registry';

// Which Timeline gets a key is a question about all the Timelines of a page, so this state is shared by them.
/** The roots that listen, in the order they registered, with their key target: `null` for none. */
const activeRoots = new Map<HTMLElement, () => HTMLElement | Document | null>();
/** The root that last got a press or the focus of the browser. */
let lastUsedRoot: HTMLElement | null = null;
/** The same root while nothing outside it got a press or the focus since. */
let rootInUse: HTMLElement | null = null;

function forgetRoot(root: HTMLElement): void {
  activeRoots.delete(root);
  if (lastUsedRoot === root) {
    lastUsedRoot = null;
  }
  if (rootInUse === root) {
    rootInUse = null;
  }
}

/**
 * Whether a key pressed on `node` is for the Timeline of `root`: inside the root, or outside every Timeline while
 * this one is in use. With a key target, being the one that was used last among the Timelines whose key target has
 * the node is enough, and the first of them while none of them was used.
 */
function ownsKey(root: HTMLElement, node: EventTarget | null, hasKeyTarget: boolean): boolean {
  if (node instanceof Node && root.contains(node)) {
    return true;
  }
  const connected = [...activeRoots.keys()].filter(other => other.isConnected);
  if (!root.isConnected || connected.some(other => node instanceof Node && other.contains(node))) {
    return false;
  }
  if (!hasKeyTarget) {
    return rootInUse === root;
  }
  const eligible = connected.filter(other => {
    const target = activeRoots.get(other)?.();
    return target != null && node instanceof Node && target.contains(node);
  });
  return (lastUsedRoot && eligible.includes(lastUsedRoot) ? lastUsedRoot : eligible[0]) === root;
}

/** The keyboard listener of one Timeline. */
export interface KeyListener {
  /** Listens on the key target from now on, or on the page for `null`. */
  setTarget(target: HTMLElement | Document | null): void;
  /** Stops listening, and forgets the root for the choice of the Timeline that gets a key. */
  stop(): void;
}

const BACK_AND_FORWARD = new Set(['ArrowLeft', 'ArrowRight']);

/**
 * Browsers go back or forward with Alt or Cmd and a left or right arrow, which would leave the page of a Timeline for a
 * key that missed its Binding, such as a nudge without a Selection.
 */
function keepPage(event: KeyboardEvent): void {
  if (BACK_AND_FORWARD.has(event.key) && (event.altKey || event.metaKey || event.ctrlKey)) {
    event.preventDefault();
  }
}

/** Sends the keys of the Timeline of `root` to the View. A key that a Binding handled is not left to the browser. */
export function listenForKeys(
  root: HTMLElement,
  view: View,
  registry: Registry,
  initialTarget: HTMLElement | Document | null,
): KeyListener {
  const apple = isApple();
  const page = root.ownerDocument;
  let target = initialTarget;

  const onKeyDown = (event: KeyboardEvent): void => {
    // A key in a control of the app is typed into the control, unless the control is an Item element.
    const control = event.target instanceof Element ? event.target.closest(CONTROLS) : null;
    // AltGr types a character on Windows and Linux, and the browser reports it as Ctrl and Alt. Firefox on a Mac
    // reports Option as AltGraph, and there it stays Alt.
    const altGraph = !apple && event.getModifierState('AltGraph');
    // With the other of the two keys held, the press is a shortcut of the system or the browser.
    const other = !altGraph && (apple ? event.ctrlKey : event.metaKey);
    if ((control && !registry.itemIds.has(control)) || other || event.isComposing) {
      return;
    }
    const outside = !(event.target instanceof Node && root.contains(event.target));
    if (!outside) {
      keepPage(event);
    }
    // A key from outside the root that another listener cancelled is that listener's key.
    if ((outside && event.defaultPrevented) || !ownsKey(root, event.target, target !== null)) {
      return;
    }
    const handled = view.input({
      type: 'key',
      key: event.key,
      code: event.code,
      shift: event.shiftKey,
      alt: event.altKey && !altGraph,
      mod: apple ? event.metaKey : event.ctrlKey && !altGraph,
      repeat: event.repeat,
    });
    if (handled) {
      event.preventDefault();
    }
  };
  let stopKeys = listen(target ?? page, 'keydown', onKeyDown);

  activeRoots.set(root, () => target);
  // A press inside the root whose focus has not arrived yet.
  let pressed = false;
  const onUse = (event: Event): void => {
    const node = event.target instanceof Node ? event.target : null;
    const press = pressed;
    pressed = false;
    if (node && root.contains(node)) {
      lastUsedRoot = root;
      rootInUse = root;
      pressed = event.type === 'pointerdown';
    } else if (press && event.type === 'focusin' && node?.contains(root)) {
      // A press on a part of the root that takes no focus gives it to the closest ancestor that does, such as a tab
      // panel: the user is still in the Timeline. Without the press, as with Shift+Tab, the user went there.
      return;
    } else if (rootInUse === root) {
      rootInUse = null;
    }
  };
  // In the capture phase, so that a listener that stops the event does not hide the press.
  // The focus of a press arrives before the release. A press that moved no focus, as on an element that has it, ends
  // there, so a later focus by keys, such as Shift+Tab to an ancestor, is not taken for its focus.
  const endPress = (): void => {
    pressed = false;
  };
  const stopUse = combine([
    listen(page, 'pointerdown', onUse, { capture: true }),
    listen(page, 'focusin', onUse, { capture: true }),
    listen(page, 'pointerup', endPress, { capture: true }),
    listen(page, 'pointercancel', endPress, { capture: true }),
  ]);

  return {
    setTarget(next) {
      stopKeys();
      target = next;
      stopKeys = listen(target ?? page, 'keydown', onKeyDown);
    },
    stop() {
      stopKeys();
      stopUse();
      forgetRoot(root);
    },
  };
}
