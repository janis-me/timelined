import type { Binding } from './bindings';
import type { CommandDefs } from './commands';
import type { Constraint } from './constraints';
import { TimelinedError } from './errors';
import type { ItemTypeDef, PartialItemOptions } from './item-options';
import type { PointerHandler } from './pointer';
import type { AnyItem } from './records';
import type { SnapSource } from './snapping';
import type { BeforeCommitHook, TimelineInstance } from './timeline';

/**
 * A part of the behavior of a Timeline, by name. Its fields take effect as soon as it is in the list of Plugins. Only
 * `setup` has a lifecycle: it runs on `timeline.mount()`, or at once when the Plugin is added to a mounted Timeline,
 * and the function it returns runs when the Plugin goes or the Timeline unmounts.
 */
export interface Plugin<TItem extends AnyItem = AnyItem> {
  /** Names the Plugin. Two Plugins with the same name cannot be in one list, except to replace a default. */
  name: string;
  commands?: Partial<CommandDefs<TItem>>;
  bindings?: readonly Binding[];
  /** Take presses of a pointer. Those of a later Plugin get a press first. */
  pointerHandlers?: readonly PointerHandler<TItem>[];
  /** Merged with the others by `key`: a Constraint with the key of an earlier one replaces it in place. */
  constraints?: readonly Constraint<TItem>[];
  /** Merged with the others by `key`, as Constraints are. */
  snapSources?: readonly SnapSource<TItem>[];
  /** Merged by type name. The `itemTypes` option of the Timeline wins over them. */
  itemTypes?: Readonly<Record<string, ItemTypeDef<TItem>>>;
  /** Defaults for every Item, below the `itemOptions` option of the Timeline. */
  itemOptions?: PartialItemOptions;
  /**
   * Runs before each Transaction commits, after its function, and for the Preview of a Gesture: it can write more into
   * the Transaction, or abort it. The hooks of all Plugins run in list order, and again until a round leaves every
   * record as it found it, compared one level deep, so a hook writes a value that did not change as the same object.
   * They do not run for the sources `history` and `remote`. A hook added at runtime comes with `timeline.use`.
   */
  beforeCommit?(...args: Parameters<BeforeCommitHook<TItem>>): void;
  // biome-ignore lint/suspicious/noConfusingVoidType: a setup that undoes nothing has no return statement.
  setup?(timeline: TimelineInstance<TItem>): void | (() => void);
}

/** Everything that the defaults, the Plugins and the options of a Timeline configure, merged. */
export interface TimelineConfig<TItem extends AnyItem = AnyItem> {
  plugins: readonly Plugin<TItem>[];
  commands: Partial<CommandDefs<TItem>>;
  bindings: readonly Binding[];
  /** In list order: the View asks them from the last. */
  pointerHandlers: readonly PointerHandler<TItem>[];
  constraints: readonly Constraint<TItem>[];
  snapSources: readonly SnapSource<TItem>[];
  itemTypes: Readonly<Record<string, ItemTypeDef<TItem>>>;
  itemOptions: PartialItemOptions;
  hooks: readonly BeforeCommitHook<TItem>[];
}

/** A list that replaces the defaults, or a function that gets them and returns the list to use. */
export type ListOption<T> = readonly T[] | ((defaults: readonly T[]) => readonly T[]) | undefined;

const fromOption = <T>(given: ListOption<T>, defaults: readonly T[]): readonly T[] =>
  typeof given === 'function' ? given(defaults) : (given ?? defaults);

/**
 * The Plugins to use: the same object once, and a Plugin with the name of a default in the place of that default.
 * Two other Plugins with the same name are a mistake.
 */
export function pluginList<TItem extends AnyItem>(
  defaults: readonly Plugin<TItem>[],
  given: ListOption<Plugin<TItem>>,
  added: readonly Plugin<TItem>[],
): Plugin<TItem>[] {
  const list: Plugin<TItem>[] = [];
  const defaultSet = new Set(defaults);
  for (const plugin of [...fromOption(given, defaults), ...added]) {
    const index = list.findIndex(listed => listed.name === plugin.name);
    const other = list[index];
    if (other === plugin) {
      continue;
    }
    if (!other) {
      list.push(plugin);
    } else if (defaultSet.has(other) && !defaultSet.has(plugin)) {
      list[index] = plugin;
    } else {
      throw new TimelinedError('duplicate-plugin', `Two Plugins are named "${plugin.name}".`);
    }
  }
  return list;
}

/** A list in which an entry with the key of an earlier one replaces it in place. */
function byKey<T extends { key: string }>(lists: readonly (readonly T[] | undefined)[]): T[] {
  const merged: T[] = [];
  for (const entry of lists.flatMap(list => list ?? [])) {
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

function hookOf<TItem extends AnyItem>(plugin: Plugin<TItem>): BeforeCommitHook<TItem> | undefined {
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
export const configKeys = ['plugins', 'bindings', 'constraints', 'snapSources', 'itemTypes', 'itemOptions'] as const;

/** What the options of a Timeline add to the Plugins. */
export interface ConfigOptions<TItem extends AnyItem> {
  bindings?: ListOption<Binding>;
  constraints?: ListOption<Constraint<TItem>>;
  snapSources?: ListOption<SnapSource<TItem>>;
  itemTypes?: Readonly<Record<string, ItemTypeDef<TItem>>> | undefined;
  itemOptions?: PartialItemOptions | undefined;
}

/**
 * The configuration of a Timeline: the parts of the Plugins in list order, and on top the options of the Timeline.
 * For Bindings, Constraints and snap sources a list in the options replaces what the Plugins give, and a function gets
 * it.
 */
export function resolveConfig<TItem extends AnyItem>(
  plugins: readonly Plugin<TItem>[],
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
    bindings: fromOption(
      options.bindings,
      plugins.flatMap(plugin => plugin.bindings ?? []),
    ),
    pointerHandlers: plugins.flatMap(plugin => plugin.pointerHandlers ?? []),
    constraints: fromOption(options.constraints, byKey(plugins.map(plugin => plugin.constraints))),
    snapSources: fromOption(options.snapSources, byKey(plugins.map(plugin => plugin.snapSources))),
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
