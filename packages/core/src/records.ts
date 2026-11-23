/** The loose base type of an Item. A Span has a `duration`, a Point does not. */
export interface AnyItem {
  id: string;
  /** Names the kind of Item. An adapter picks the renderer by it. */
  type?: string;
  /** Without one, the Item is in the row of a Timeline without Tracks. */
  trackId?: string;
  /** Integer time in the unit of the TimeModel. */
  start: number;
  duration?: number;
  label?: string;
}

/** The loose base type of a Track. Tracks form a tree through `parentId`. */
export interface AnyTrack {
  id: string;
  parentId?: string;
  /** A collapsed Track hides every Track below it. */
  collapsed?: boolean;
}

/** One Track as a row. A Timeline without Tracks has one row without a `trackId`. */
export interface TrackRow {
  trackId: string | undefined;
  /** 1 for a Track without a parent. */
  level: number;
}

/** The set of things the user has picked to act on. */
export interface Selection {
  kind: 'item';
  ids: readonly string[];
}
