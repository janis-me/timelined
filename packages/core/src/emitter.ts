type Listener<TPayload> = (payload: TPayload) => void;

export interface Emitter<TEvents> {
  /** Returns the function that stops the listener. */
  on<TName extends keyof TEvents>(event: TName, listener: Listener<TEvents[TName]>): () => void;
  emit<TName extends keyof TEvents>(event: TName, payload: TEvents[TName]): void;
}

/**
 * Events by name. An event that a listener causes waits until every listener got the current one,
 * so all of them see the events in the order they happened. `call` runs a listener, which is code of the app.
 */
export function createEmitter<TEvents>(call: (run: () => void) => void): Emitter<TEvents> {
  const listeners = new Map<keyof TEvents, Set<Listener<never>>>();
  const pending: (() => void)[] = [];
  let emitting = false;

  return {
    on(event, listener) {
      const ofEvent = listeners.get(event) ?? new Set();
      listeners.set(event, ofEvent);
      ofEvent.add(listener);
      return () => {
        ofEvent.delete(listener);
      };
    },
    emit<TName extends keyof TEvents>(event: TName, payload: TEvents[TName]) {
      // The cast: the map holds the listeners of every event, and these are the ones of this event.
      const current = [...(listeners.get(event) ?? [])] as Listener<TEvents[TName]>[];
      pending.push(() => {
        for (const listener of current) {
          call(() => listener(payload));
        }
      });
      if (emitting) {
        return;
      }
      emitting = true;
      try {
        for (let next = pending.shift(); next; next = pending.shift()) {
          next();
        }
      } finally {
        emitting = false;
      }
    },
  };
}
