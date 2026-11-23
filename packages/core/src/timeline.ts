import { atom, type Readable } from './reactive';
import type { AnyItem, Selection } from './records';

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
  defaultSelection?: Selection;
}

export interface TimelineInstance<TItem extends AnyItem = AnyItem> {
  readonly state: {
    readonly items: Readable<ReadonlyMap<string, TItem>>;
    readonly selection: Readable<Selection>;
  };
  readonly commands: CommandFunctions;
  getItem(id: string): TItem | undefined;
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

export function createTimeline<TItem extends AnyItem = AnyItem>(
  options: TimelineOptions<TItem> = {},
): TimelineInstance<TItem> {
  const items = atom<ReadonlyMap<string, TItem>>(new Map((options.defaultItems ?? []).map(item => [item.id, item])));
  const selection = atom<Selection>(options.defaultSelection ?? { kind: 'item', ids: [] });

  // An equal Selection keeps its object, so nothing that reads it updates.
  function setSelection(next: Selection): void {
    const current = selection.get();
    if (current.kind !== next.kind || !sameIds(current.ids, next.ids)) {
      selection.set(next);
    }
  }

  return {
    state: { items, selection },
    commands: {
      select: ({ ids }) => setSelection({ kind: 'item', ids: [...ids] }),
      clearSelection: () => setSelection({ kind: 'item', ids: [] }),
    },
    getItem: id => items.get().get(id),
  };
}
