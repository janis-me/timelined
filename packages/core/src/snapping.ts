/** Where the change of a Preview snapped: the time where the edge is, and the key of the source of that time. */
export interface Snap {
  /** Where the edge that snapped is, after the snap. */
  time: number;
  /** The `key` of the snap source that gave the time. */
  source: string;
}
