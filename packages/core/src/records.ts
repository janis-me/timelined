/** The loose base type of an Item. A Span has a `duration`, a Point does not. */
export interface AnyItem {
  id: string;
  /** Integer time in the unit of the TimeModel. */
  start: number;
  duration?: number;
  label?: string;
}

/** The set of things the user has picked to act on. */
export interface Selection {
  kind: 'item';
  ids: readonly string[];
}
