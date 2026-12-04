import type { Binding } from './bindings';
import type { AnyCommands, CommandDef, CommandDefs, NoCommands } from './commands';
import { TimelinedError } from './errors';
import type { ItemTypeDef, PartialItemOptions } from './item-options';
import type { PointerHandler } from './pointer';
import type { Item } from './records';
import type { BeforeCommitContext, BeforeCommitHook, TimelineInstance } from './timeline';
import type { TransactionWriter } from './transaction';

/**
 * Lists that Plugins and the options of a Timeline add to, by name, such as the Constraints. The core has none: a
 * package adds its lists by declaration merging, as `@timelined/plugins` adds `constraints` and `snapSources`. Each
 * entry has a `key`, and the core merges each list by it. `_TItem` is the type of the Items, for the entries.
 *
 * ```ts
 * declare module '@timelined/core' {
 *   interface PluginLists<_TItem extends Item = Item> {
 *     markers: { key: string; time: number };
 *   }
 * }
 * ```
 */
// biome-ignore lint/suspicious/noEmptyInterface: packages add their lists to it by declaration merging.
export interface PluginLists<_TItem extends Item = Item> {}

/** Entries for the lists of `PluginLists`, by name. */
export type Lists<TItem extends Item = Item> = {
  [Name in keyof PluginLists<TItem>]?: readonly PluginLists<TItem>[Name][];
};

/**
 * The Commands that a Plugin may run: its own, and those it uses of other Plugins, which may be missing. A pointer
 * handler that is defined apart from its Plugin is typed with it:
 * `PointerHandler<Item, PluginCommands<MyCommands, MyUses>>`.
 */
export type PluginCommands<TCommands extends object, TUses extends object> = TCommands & Partial<TUses>;

/**
 * A part of the behavior of a Timeline, by name. Its fields take effect as soon as it is in the list of Plugins. Only
 * `setup` has a lifecycle.
 *
 * `TCommands` are the Commands it brings, as an interface that its module exports, such as `SelectionCommands`.
 * `TUses` are the Commands of other Plugins that its Bindings and its code run, named by their interfaces:
 * `Pick<SelectionCommands, 'select'>`. Its code sees those as optional, because the app may leave their Plugin out or
 * replace it, and a Binding of a Command that no Plugin brings is left to the page. The type of `timeline.commands`
 * comes from the Plugins of the list.
 */
export interface Plugin<
  TItem extends Item = Item,
  TCommands extends object = NoCommands,
  TUses extends object = NoCommands,
> {
  /** Names the Plugin. Two Plugins with the same name cannot be in one list. */
  name: string;
  /** The Commands it brings, by name. A Command of a later Plugin with the same name replaces it. */
  commands?: CommandDefs<TCommands, TItem, PluginCommands<TCommands, TUses>>;
  /** The keys of its Commands and of those it uses. The `bindings` option of the Timeline can replace them. */
  bindings?: readonly Binding<TCommands & TUses>[];
  /** Takes presses of a pointer. Those of a later Plugin get a press first. */
  pointerHandlers?: readonly PointerHandler<TItem, PluginCommands<TCommands, TUses>>[];
  /** Entries for lists, merged with those of the other Plugins by `key`: an entry with the key of an earlier one replaces it in place. */
  lists?: Lists<TItem>;
  /** Merged by type name. The `itemTypes` option of the Timeline wins over them. */
  itemTypes?: Readonly<Record<string, ItemTypeDef<TItem>>>;
  /** Defaults for every Item, below the `itemOptions` option of the Timeline. */
  itemOptions?: PartialItemOptions;
  /**
   * Attributes for the element of an Item, such as `data-movable` for a cursor or `aria-selected`, which
   * `@timelined/dom` writes. Those of a later Plugin win, and `undefined` leaves one out. It is asked again for an Item
   * when the Item or its Track changes, when it is selected or no longer, gets or loses the Focus, or comes into or
   * leaves the Preview, and when the Plugins or the Tracks change. So it reads only the state of its own Item, and not
   * that of others, such as how many Items are selected. It never names an attribute that the DOM package writes
   * itself, such as `data-selected` or `tabindex`.
   */
  itemAttributes?(
    item: TItem,
    timeline: TimelineInstance<TItem, PluginCommands<TCommands, TUses>>,
  ): Readonly<Record<string, string | undefined>>;
  /**
   * Runs before each Transaction commits, after its function, and for a Preview: it can write more into the
   * Transaction, or abort it. The hooks of all Plugins run in list order, and again until a round leaves every record as
   * it found it, compared one level deep, so a hook writes a value that did not change as the same object. They do not
   * run for the sources `history` and `remote`. A hook added at runtime comes with `timeline.use`.
   */
  beforeCommit?(tx: TransactionWriter<TItem>, context: BeforeCommitContext<TItem>): void;
  /**
   * Runs on `timeline.mount()`, or at once when the Plugin is added to a mounted Timeline. The function it returns runs
   * when the Plugin goes or the Timeline unmounts.
   */
  // biome-ignore lint/suspicious/noConfusingVoidType: a setup that undoes nothing has no return statement.
  setup?(timeline: TimelineInstance<TItem, PluginCommands<TCommands, TUses>>): void | (() => void);
}

/**
 * A Plugin with any Commands: what a list of Plugins holds. A list or a parameter typed with it takes every Plugin, but
 * the Commands of a Plugin typed as `AnyPlugin` are not known, so `timeline.commands` does not have them.
 */
// biome-ignore lint/suspicious/noExplicitAny: a Plugin's Commands reach its code in both directions, so no other type takes every Plugin.
export type AnyPlugin<TItem extends Item = Item> = Plugin<TItem, any, any>;

type UnionToIntersection<TUnion> = (TUnion extends unknown ? (union: TUnion) => void : never) extends (
  intersection: infer TIntersection,
) => void
  ? TIntersection
  : never;

/** Whether a Plugin brings Commands of any name, as an `AnyPlugin` does, whose Commands are not known. */
type IsAnyPlugin<TPlugin> = TPlugin extends { commands?: infer TDefs }
  ? string extends keyof NonNullable<TDefs>
    ? true
    : false
  : false;

/**
 * The Plugins of a list whose Commands are known, as a union. Mapped element by element, because the union of the
 * elements themselves is only `AnyPlugin` once one is in the list.
 */
type Typed<TPlugins extends readonly unknown[]> = {
  [TIndex in keyof TPlugins]: IsAnyPlugin<TPlugins[TIndex]> extends true ? never : TPlugins[TIndex];
}[number];

/** The Commands that one of the Plugins of a union brings. */
type BroughtBy<TPlugin> = TPlugin extends Plugin<infer _TItem, infer TCommands, infer _TUses> ? TCommands : never;

/**
 * The Commands that a list of Plugins brings: the type of `timeline.commands` of a Timeline with that list. Name it
 * once for the app, `type AppCommands = CommandsOf<typeof plugins>`, and use it where the Timeline comes without its
 * list, such as in a component that gets it from a context: `useTimeline<TimelineInstance<Clip, AppCommands>>()`.
 * A Plugin typed as `AnyPlugin` adds none, as its Commands are not known: run them with their interface named.
 */
export type CommandsOf<TPlugins extends readonly unknown[]> = UnionToIntersection<BroughtBy<Typed<TPlugins>>> & {};

/**
 * The Commands that the Bindings of the options may name: those of the list, or any, when an `AnyPlugin` is in it,
 * whose Commands are not known. A function that wraps `createTimeline` types the options it passes on with it, as
 * `createTimeline` does: `TimelineOptions<TItem, BindableCommands<TPlugins>>`.
 */
export type BindableCommands<TPlugins extends readonly unknown[]> = true extends {
  [TIndex in keyof TPlugins]: IsAnyPlugin<TPlugins[TIndex]>;
}[number]
  ? AnyCommands
  : CommandsOf<TPlugins>;

/**
 * `TName` when a Plugin of a union brings it with arguments that neither fit into `TArgs` nor take them. It compares
 * the whole argument of each Plugin, so an argument that is a union itself, such as a boolean, is no clash.
 */
type Disagrees<TPlugin, TName, TArgs> =
  TPlugin extends Plugin<infer _TItem, infer TCommands, infer _TUses>
    ? TName extends keyof TCommands
      ? [TCommands[TName]] extends [TArgs]
        ? never
        : [TArgs] extends [TCommands[TName]]
          ? never
          : TName
      : never
    : never;

/** The Commands that two Plugins of a union bring with other arguments. */
type ClashingBrought<TPlugin, TAll = TPlugin> =
  TPlugin extends Plugin<infer _TItem, infer TCommands, infer _TUses>
    ? { [TName in keyof TCommands]: Disagrees<TAll, TName, TCommands[TName]> }[keyof TCommands]
    : never;

/**
 * The Commands that a Plugin of a union uses with arguments that the Plugin that brings them does not take. Arguments
 * go from the user to the one that brings the Command, so that one may take more, such as another optional field.
 */
type ClashingUses<TPlugin, TAll> =
  TPlugin extends Plugin<infer _TItem, infer _TCommands, infer TUses>
    ? {
        [TName in keyof TUses & keyof TAll]: [TUses[TName]] extends [TAll[TName]] ? never : TName;
      }[keyof TUses & keyof TAll]
    : never;

/**
 * Nothing for a list of Plugins that agree on their Commands, and else a type that names the Command they disagree on,
 * so a list in which two Plugins bring one Command with other arguments, or a Plugin uses a Command with other
 * arguments than the one that brings it, does not compile. A function that wraps `createTimeline` adds it to the type
 * of its options, `options: { plugins?: TPlugins } & CheckPlugins<TPlugins>`, so the check holds for its callers too.
 */
export type CheckPlugins<TPlugins extends readonly unknown[]> = CheckTyped<Typed<TPlugins>, CommandsOf<TPlugins>>;

/** The check of the Plugins whose Commands are known: an `AnyPlugin` has nothing to check. */
type CheckTyped<TPlugin, TAll> = [ClashingBrought<TPlugin>] extends [never]
  ? [ClashingUses<TPlugin, TAll>] extends [never]
    ? unknown
    : {
        plugins: `Error: a Plugin uses the Command "${ClashingUses<TPlugin, TAll> & string}" with other arguments than the Plugin that brings it.`;
      }
  : { plugins: `Error: two Plugins bring the Command "${ClashingBrought<TPlugin> & string}" with other arguments.` };

/**
 * Everything that the Plugins and the options of a Timeline configure, merged: what `timeline.state.config` holds.
 * Read it to see what is in effect, such as the Bindings for a list of the keys, or the snap sources for a drag of the
 * app that snaps as the editing Plugin does.
 */
export interface TimelineConfig<TItem extends Item = Item> {
  /** The Plugins, in order, each once. */
  plugins: readonly AnyPlugin<TItem>[];
  /** The Commands of every Plugin, by name. */
  commands: Readonly<Record<string, CommandDef<unknown, TItem, AnyCommands>>>;
  /** The Bindings of the Plugins, or of the `bindings` option. */
  bindings: readonly Binding[];
  /** In list order: the View asks them from the last. */
  pointerHandlers: readonly PointerHandler<TItem, AnyCommands>[];
  /** Each list of the Plugins merged by key, or of the `lists` option. A list that nothing gives is not there. */
  lists: Readonly<Lists<TItem>>;
  /** The Item types of the Plugins and of the `itemTypes` option, merged by name. */
  itemTypes: Readonly<Record<string, ItemTypeDef<TItem>>>;
  /** The defaults for every Item: those of the Plugins, with the `itemOptions` option on top. */
  itemOptions: PartialItemOptions;
  /** The `beforeCommit` hooks of the Plugins, in list order. */
  hooks: readonly BeforeCommitHook<TItem>[];
}

/**
 * A list of the options of a Timeline, such as `bindings`: a list that replaces what the Plugins give, or a function
 * that gets it and returns the list to use, such as `defaults => [...defaults, myBinding]`. Without it, what the
 * Plugins give.
 */
export type ListOption<T> = readonly T[] | ((defaults: readonly T[]) => readonly T[]) | undefined;

/** The list that a `ListOption` gives: the list, or what its function makes of the defaults, or the defaults without it. */
export const applyListOption = <T>(given: ListOption<T>, defaults: readonly T[]): readonly T[] =>
  typeof given === 'function' ? given(defaults) : (given ?? defaults);

/** The Plugins to use, in order: the same object once. Two Plugins with the same name are a mistake. */
export function pluginList<TItem extends Item>(plugins: readonly AnyPlugin<TItem>[]): AnyPlugin<TItem>[] {
  const list: AnyPlugin<TItem>[] = [];
  for (const plugin of plugins) {
    const other = list.find(listed => listed.name === plugin.name);
    if (other === plugin) {
      continue;
    }
    if (other) {
      throw new TimelinedError('duplicate-plugin', `Two Plugins are named "${plugin.name}".`);
    }
    list.push(plugin);
  }
  return list;
}

/** A list in which an entry with the key of an earlier one replaces it in place. Throws for an entry without a key. */
function byKey<T extends { key: string }>(name: string, lists: readonly (readonly T[] | undefined)[]): T[] {
  const merged: T[] = [];
  for (const entry of lists.flatMap(list => list ?? [])) {
    if (typeof entry.key !== 'string') {
      throw new TimelinedError('invalid-argument', `An entry of the list "${name}" has no key.`);
    }
    const index = merged.findIndex(other => other.key === entry.key);
    if (index === -1) {
      merged.push(entry);
    } else {
      merged[index] = entry;
    }
  }
  return merged;
}

/** The fields of `over` that are defined, on top of `under`. */
function definedOver<T extends object>(under: T, over: T | undefined): T {
  const merged = { ...under } as Record<string, unknown>;
  for (const [key, value] of Object.entries(over ?? {})) {
    if (value !== undefined) {
      merged[key] = value;
    }
  }
  // The cast: the fields of two objects of the same type.
  return merged as T;
}

// The hook of each Plugin, bound once, so it is the same function in every config.
const hooksOf = new WeakMap<object, BeforeCommitHook<never>>();

function hookOf<TItem extends Item>(plugin: AnyPlugin<TItem>): BeforeCommitHook<TItem> | undefined {
  const { beforeCommit } = plugin;
  if (!beforeCommit) {
    return undefined;
  }
  let hook = hooksOf.get(plugin) as BeforeCommitHook<TItem> | undefined;
  if (!hook) {
    hook = beforeCommit.bind(plugin);
    hooksOf.set(plugin, hook as BeforeCommitHook<never>);
  }
  return hook;
}

/** The options of a Timeline that its config is made from. */
export const configKeys = ['plugins', 'bindings', 'lists', 'itemTypes', 'itemOptions'] as const;

const isPlainObject = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;

/**
 * Whether two values of an option of the config are the same, compared one level deep: two arrays with the same
 * entries, or two objects with the same values, are, so a new array or object with the same contents, as a render
 * passes it, keeps the config. A function is compared as itself.
 */
export function sameConfigOption(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((entry, index) => entry === b[index]);
  }
  // Only plain objects: a Map or an instance of a class has no own keys to compare.
  if (!(isPlainObject(a) && isPlainObject(b))) {
    return false;
  }
  const [aValues, bValues] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const keys = Object.keys(aValues);
  return (
    keys.length === Object.keys(bValues).length &&
    keys.every(key => Object.hasOwn(bValues, key) && aValues[key] === bValues[key])
  );
}

/** The `lists` option of a Timeline: for each list, a list that replaces what the Plugins give, or a function that gets it. */
export type ListOptions<TItem extends Item = Item> = {
  [Name in keyof PluginLists<TItem>]?: ListOption<PluginLists<TItem>[Name]>;
};

/** Each list that a Plugin or the options give, merged by key, with the options on top. */
function mergeLists<TItem extends Item>(
  plugins: readonly AnyPlugin<TItem>[],
  options: ListOptions<TItem> | undefined,
): Lists<TItem> {
  // The casts: the core knows no list by name, and handles every one as a list of entries with a key. Own keys only,
  // so a list named like a member of every object, such as `toString`, is one like any other.
  const listOf = (lists: object | undefined, name: string): unknown =>
    lists && Object.hasOwn(lists, name) ? (lists as Record<string, unknown>)[name] : undefined;
  const names = new Set([...plugins.flatMap(plugin => Object.keys(plugin.lists ?? {})), ...Object.keys(options ?? {})]);
  const merged: Record<string, readonly { key: string }[]> = Object.create(null);
  for (const name of names) {
    const fromPlugins = byKey(
      name,
      plugins.map(plugin => listOf(plugin.lists, name) as readonly { key: string }[] | undefined),
    );
    merged[name] = applyListOption(listOf(options, name) as ListOption<{ key: string }>, fromPlugins);
  }
  return merged as Lists<TItem>;
}

/** What the options of a Timeline add to the Plugins. */
export interface ConfigOptions<TItem extends Item> {
  bindings?: ListOption<Binding>;
  lists?: ListOptions<TItem> | undefined;
  itemTypes?: Readonly<Record<string, ItemTypeDef<TItem>>> | undefined;
  itemOptions?: PartialItemOptions | undefined;
}

/**
 * The configuration of a Timeline: the parts of the Plugins in list order, and on top the options of the Timeline.
 * For Bindings and each list a list in the options replaces what the Plugins give, and a function gets it.
 */
export function resolveConfig<TItem extends Item>(
  plugins: readonly AnyPlugin<TItem>[],
  options: ConfigOptions<TItem>,
): TimelineConfig<TItem> {
  const itemTypes: Record<string, ItemTypeDef<TItem>> = {};
  for (const types of [...plugins.map(plugin => plugin.itemTypes), options.itemTypes]) {
    for (const [name, type] of Object.entries(types ?? {})) {
      const earlier = itemTypes[name];
      itemTypes[name] = { ...earlier, ...type, options: definedOver(earlier?.options ?? {}, type.options) };
    }
  }
  return {
    plugins,
    commands: Object.assign({}, ...plugins.map(plugin => plugin.commands)),
    bindings: applyListOption(
      options.bindings,
      plugins.flatMap(plugin => plugin.bindings ?? []),
    ),
    pointerHandlers: plugins.flatMap(plugin => plugin.pointerHandlers ?? []),
    lists: mergeLists(plugins, options.lists),
    itemTypes,
    itemOptions: [...plugins.map(plugin => plugin.itemOptions), options.itemOptions].reduce<PartialItemOptions>(
      (merged, level) => definedOver(merged, level),
      {},
    ),
    hooks: plugins.flatMap(plugin => {
      const hook = hookOf(plugin);
      return hook ? [hook] : [];
    }),
  };
}
