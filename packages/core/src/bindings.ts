import type { CommandCall } from './commands';

/**
 * A key and the Command it runs. The key is the `key` of a keyboard event, with the modifier keys before it:
 * `ArrowRight`, `Mod+a`, `Shift+Alt+ArrowUp`. `Mod` is the Command key on Apple devices and Ctrl elsewhere.
 * The space bar is `Space`. A letter matches in both cases.
 */
export type Binding = CommandCall & { key: string };

/** A key press that is already read from the event of the platform. */
export interface KeyPress {
  /** As `KeyboardEvent.key`. */
  key: string;
  shift: boolean;
  alt: boolean;
  /** The Command key on Apple devices and Ctrl elsewhere. */
  mod: boolean;
}

const arrows = { ArrowLeft: 'previous', ArrowRight: 'next', ArrowUp: 'up', ArrowDown: 'down' } as const;

/** An arrow key moves the Focus and the Selection with it. With Mod it moves the Focus alone. */
export const defaultBindings: readonly Binding[] = [
  ...Object.entries(arrows).flatMap(([key, direction]): Binding[] => [
    { key, command: 'focusNext', args: { direction } },
    { key: `Mod+${key}`, command: 'focusNext', args: { direction, select: false } },
  ]),
  { key: 'Enter', command: 'toggleSelection' },
  { key: 'Mod+a', command: 'selectAll' },
  { key: 'Delete', command: 'remove' },
  { key: 'Backspace', command: 'remove' },
  { key: 'Space', command: 'togglePlay' },
];

function matches(binding: Binding, press: KeyPress): boolean {
  const parts = binding.key.split('+');
  const key = parts.at(-1) === 'Space' ? ' ' : (parts.at(-1) as string);
  const mods = parts.slice(0, -1);
  return (
    key.toLowerCase() === press.key.toLowerCase() &&
    mods.includes('Shift') === press.shift &&
    mods.includes('Alt') === press.alt &&
    mods.includes('Mod') === press.mod
  );
}

/** The last Binding with the key of the press, so that a Binding added later wins. */
export function findBinding(bindings: readonly Binding[], press: KeyPress): Binding | undefined {
  return bindings.findLast(binding => matches(binding, press));
}
