export type Cleanup = () => void;

/** Listens to an event and returns the cleanup that stops it. */
export function listen<TType extends keyof GlobalEventHandlersEventMap>(
  target: HTMLElement | Document,
  type: TType,
  listener: (event: GlobalEventHandlersEventMap[TType]) => void,
  options?: AddEventListenerOptions,
): Cleanup {
  // The cast: an element and a document have different event maps, and the events of this map are in both.
  const node = target as HTMLElement;
  node.addEventListener(type, listener, options);
  return () => node.removeEventListener(type, listener, options);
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
