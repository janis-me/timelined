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
