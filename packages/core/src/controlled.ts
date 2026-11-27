/** What the owner of a controlled value was last told. */
export interface Reported<TValue> {
  get(): TValue | null;
  set(value: TValue): void;
  /** For when the owner passes a value, changed or not: that is its answer to what it was told. */
  clear(): void;
}

/**
 * Keeps the value that was reported to the owner of a controlled value, so that a change right after it builds on it.
 * It is kept until the owner passes a value again, and at most until the code that made the change is done:
 * an owner that has not answered by then has rejected the change. `onExpire` runs then.
 */
export function createReported<TValue>(onExpire?: () => void): Reported<TValue> {
  let reported: TValue | null = null;
  const clear = (): void => {
    reported = null;
  };
  return {
    get: () => reported,
    set(value) {
      reported = value;
      void Promise.resolve().then(() => {
        // Only the value of this call: a later one is kept until its own code is done.
        if (reported === value) {
          clear();
          onExpire?.();
        }
      });
    },
    clear,
  };
}
