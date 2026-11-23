/** What an input event hit. */
export type Target = { kind: 'item'; id: string } | { kind: 'empty' };

/** A neutral input event: an input that is already recognized, such as a click, with what it hit. */
export interface ViewInput {
  type: 'click';
  target: Target;
}
