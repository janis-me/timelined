import { atom, computed, type Readable } from './reactive';
import type { AnyItem, AnyTrack, Selection, VisibleTrack } from './records';

/** The argument of each Command, by name. `undefined` means the Command takes none. */
export interface Commands {
  select: { ids: readonly string[] };
  clearSelection: undefined;
}

export type CommandFunctions = {
  [TName in keyof Commands]: Commands[TName] extends undefined ? () => void : (args: Commands[TName]) => void;
};

export interface TimelineOptions<TItem extends AnyItem = AnyItem> {
  defaultItems?: readonly TItem[];
  defaultTracks?: readonly AnyTrack[];
  defaultSelection?: Selection;
}

export interface TimelineInstance<TItem extends AnyItem = AnyItem> {
  readonly state: {
    readonly items: Readable<ReadonlyMap<string, TItem>>;
    readonly tracks: Readable<ReadonlyMap<string, AnyTrack>>;
    /** The Tracks in display order, without the Tracks below a collapsed one. */
    readonly visibleTracks: Readable<readonly VisibleTrack[]>;
    readonly selection: Readable<Selection>;
  };
  readonly commands: CommandFunctions;
  getItem(id: string): TItem | undefined;
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function toVisibleTracks(tracks: ReadonlyMap<string, AnyTrack>): VisibleTrack[] {
  if (tracks.size === 0) {
    return [{ trackId: undefined, level: 1 }];
  }
  const children = new Map<string | undefined, AnyTrack[]>();
  for (const track of tracks.values()) {
    const siblings = children.get(track.parentId) ?? [];
    siblings.push(track);
    children.set(track.parentId, siblings);
  }
  const visibleTracks: VisibleTrack[] = [];
  const add = (parentId: string | undefined, level: number): void => {
    for (const track of children.get(parentId) ?? []) {
      visibleTracks.push({ trackId: track.id, level });
      if (!track.collapsed) {
        add(track.id, level + 1);
      }
    }
  };
  add(undefined, 1);
  return visibleTracks;
}

export function createTimeline<TItem extends AnyItem = AnyItem>(
  options: TimelineOptions<TItem> = {},
): TimelineInstance<TItem> {
  const items = atom<ReadonlyMap<string, TItem>>(new Map((options.defaultItems ?? []).map(item => [item.id, item])));
  const tracks = atom<ReadonlyMap<string, AnyTrack>>(
    new Map((options.defaultTracks ?? []).map(track => [track.id, track])),
  );
  const visibleTracks = computed(() => toVisibleTracks(tracks.get()));
  const selection = atom<Selection>(options.defaultSelection ?? { kind: 'item', ids: [] });

  // An equal Selection keeps its object, so nothing that reads it updates.
  function setSelection(next: Selection): void {
    const current = selection.get();
    if (current.kind !== next.kind || !sameIds(current.ids, next.ids)) {
      selection.set(next);
    }
  }

  return {
    state: { items, tracks, visibleTracks, selection },
    commands: {
      select: ({ ids }) => setSelection({ kind: 'item', ids: [...ids] }),
      clearSelection: () => setSelection({ kind: 'item', ids: [] }),
    },
    getItem: id => items.get().get(id),
  };
}
