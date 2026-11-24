import type { CommandCall } from './commands';

/**
 * A key and the Command it runs. The key is the `key` of a keyboard event, with the modifier keys before it:
 * `ArrowRight`, `Mod+a`, `Shift+Alt+ArrowUp`. `Mod` is the Command key on Apple devices and Ctrl elsewhere.
 * The space bar is `Space`, and the plus key is `+`, as in `Mod++`. The case of a letter does not matter, and Shift
 * only matches when the Binding names it.
 */
export type Binding = CommandCall & {
  key: string;
  /** Whether the Command runs again and again while the key is held down. Without it, it runs once per press. */
  repeat?: boolean;
};

/** A key press that is already read from the event of the platform. */
export interface KeyPress {
  /** As `KeyboardEvent.key`. */
  key: string;
  shift: boolean;
  alt: boolean;
  /** The Command key on Apple devices and Ctrl elsewhere. */
  mod: boolean;
  /** Whether the press comes from a key that is held down. Only a Binding with `repeat` runs again for it. */
  repeat: boolean;
}

const arrows = { ArrowLeft: 'previous', ArrowRight: 'next', ArrowUp: 'up', ArrowDown: 'down' } as const;

/** An arrow key moves the Focus and the Selection with it. With Mod it moves the Focus alone, with Alt the selected Items. */
export const defaultBindings: readonly Binding[] = [
  ...Object.entries(arrows).flatMap(([key, direction]): Binding[] => [
    { key, command: 'focusNext', args: { direction }, repeat: true },
    { key: `Mod+${key}`, command: 'focusNext', args: { direction, select: false }, repeat: true },
  ]),
  ...(['ArrowUp', 'ArrowDown'] as const).map(
    (key, down): Binding => ({ key: `Alt+${key}`, command: 'move', args: { trackDelta: down ? 1 : -1 } }),
  ),
  { key: 'Enter', command: 'toggleSelection' },
  { key: 'Mod+a', command: 'selectAll' },
  { key: 'Delete', command: 'remove' },
  { key: 'Backspace', command: 'remove' },
  { key: 'Space', command: 'togglePlay' },
  { key: 'Escape', command: 'cancel' },
];

function matches(binding: Binding, press: KeyPress): boolean {
  // The plus sign separates the parts, so a key that is itself a plus is the end of the string.
  const isPlus = binding.key.endsWith('+');
  const parts = (isPlus ? binding.key.slice(0, -1) : binding.key).split('+');
  const last = isPlus ? '+' : (parts.pop() as string);
  const key = last === 'Space' ? ' ' : last;
  return (
    key.toLowerCase() === press.key.toLowerCase() &&
    parts.includes('Shift') === press.shift &&
    parts.includes('Alt') === press.alt &&
    parts.includes('Mod') === press.mod
  );
}

/** The last Binding with the key of the press, so that a Binding added later wins. */
export function findBinding(bindings: readonly Binding[], press: KeyPress): Binding | undefined {
  return bindings.findLast(binding => matches(binding, press));
}
