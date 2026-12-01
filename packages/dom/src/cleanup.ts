/** Undoes what a registration or a listener set up. */
export type Cleanup = () => void;

/** One cleanup that runs each of `cleanups`, in their order. */
export function combine(cleanups: readonly Cleanup[]): Cleanup {
  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}

/** The events of a target by their type. For a union of targets, the types are those that all of them have. */
type EventsOf<TTarget> = TTarget extends Window
  ? WindowEventMap
  : TTarget extends Document
    ? DocumentEventMap
    : HTMLElementEventMap;

/** Listens to an event and returns the cleanup that stops it. */
export function listen<TTarget extends HTMLElement | Document | Window, TType extends keyof EventsOf<TTarget> & string>(
  target: TTarget,
  type: TType,
  listener: (event: EventsOf<TTarget>[TType]) => void,
  options?: AddEventListenerOptions,
): Cleanup {
  const node: EventTarget = target;
  // The cast: the event map of the target gives the event of the type, which an EventTarget does not know.
  const handler = listener as EventListener;
  node.addEventListener(type, handler, options);
  return () => node.removeEventListener(type, handler, options);
}

/**
 * Adds a registration and returns the cleanup that removes it. A later registration with the same key replaces it,
 * and its cleanup then does nothing. `onRemove` runs when the cleanup removed its registration.
 */
export function register<TKey, TValue extends object>(
  registrations: Map<TKey, TValue>,
  key: TKey,
  value: TValue,
  onRemove?: () => void,
): Cleanup {
  registrations.set(key, value);
  return () => {
    if (registrations.get(key) === value) {
      registrations.delete(key);
      onRemove?.();
    }
  };
}
