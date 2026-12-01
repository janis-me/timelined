/**
 * What went wrong: an id that another record has (`duplicate-id`), two Plugins with one name (`duplicate-plugin`), an
 * undo or a redo inside a Transaction (`in-transaction`, thrown by `@timelined/history`), a value out of its range
 * (`invalid-argument`), `beforeCommit` hooks that never settle (`too-many-rounds`), a request for too many ticks
 * (`too-many-ticks`), or a Command, Item or Track that does not exist (`unknown-command`, `unknown-item`,
 * `unknown-track`).
 */
export type TimelinedErrorCode =
  | 'duplicate-id'
  | 'duplicate-plugin'
  | 'in-transaction'
  | 'invalid-argument'
  | 'too-many-rounds'
  | 'too-many-ticks'
  | 'unknown-command'
  | 'unknown-item'
  | 'unknown-track';

/** A programmer error that would leave state invalid. Compare the `code`, not the message. */
export class TimelinedError extends Error {
  public readonly code: TimelinedErrorCode;

  public constructor(code: TimelinedErrorCode, message: string) {
    super(message);
    this.name = 'TimelinedError';
    this.code = code;
  }
}
