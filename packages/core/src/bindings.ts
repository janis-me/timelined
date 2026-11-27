import type { CommandCall } from './commands';

/**
 * A key and the Command it runs. The key is the `key` of a keyboard event, with the modifier keys before it:
 * `ArrowRight`, `Mod+a`, `Shift+Alt+ArrowUp`. `Mod` is the Command key on Apple devices and Ctrl elsewhere.
 * The space bar is `Space`, and the plus key is `+`, as in `Mod++`. The case of a letter does not matter.
 *
 * A key can also be a place on the keyboard, named as the `code` of a keyboard event: `BracketLeft`, `KeyZ`, `Digit1`.
 * That matches whatever character the layout gives there. A character matches the place it has on a US keyboard when
 * the press gives no ASCII character, as on a Russian layout, with Option on a Mac, or for a dead key.
 *
 * Shift only matches when the Binding names it, except for a symbol such as `?`, which some layouts need Shift for.
 */
export type Binding = CommandCall & {
  key: string;
  /** The mode it applies in. A Binding without it applies only outside every mode. */
  when?: 'grab' | undefined;
  /** Whether the Command runs again and again while the key is held down. Without it, it runs once per press. */
  repeat?: boolean;
};

/** A key press that is already read from the event of the platform. */
export interface KeyPress {
  /** As `KeyboardEvent.key`. */
  key: string;
  /** As `KeyboardEvent.code`. Without it, a press matches no place on the keyboard. */
  code?: string | undefined;
  shift: boolean;
  alt: boolean;
  /** The Command key on Apple devices and Ctrl elsewhere. */
  mod: boolean;
  /** Whether the press comes from a key that is held down. Only a Binding with `repeat` runs again for it. */
  repeat: boolean;
}

const arrows = { ArrowLeft: 'previous', ArrowRight: 'next', ArrowUp: 'up', ArrowDown: 'down' } as const;

/** An arrow key moves the Focus and selects the Item there. With Mod it moves the Focus alone. */
export const focusBindings: readonly Binding[] = Object.entries(arrows).flatMap(([key, direction]): Binding[] => [
  { key, command: 'focusNext', args: { direction }, repeat: true },
  { key: `Mod+${key}`, command: 'focusNext', args: { direction, select: false }, repeat: true },
]);

/** Shift and an arrow key extend the Selection from the anchor. Enter toggles, Shift+Enter selects to the Focus. */
export const selectionBindings: readonly Binding[] = [
  ...Object.entries(arrows).map(
    ([key, direction]): Binding => ({
      key: `Shift+${key}`,
      command: 'focusNext',
      args: { direction, extend: true },
      repeat: true,
    }),
  ),
  { key: 'Enter', command: 'toggleSelection' },
  { key: 'Shift+Enter', command: 'selectRange', args: {} },
  { key: 'Mod+a', command: 'selectAll' },
];

/** Alt and an arrow key move the selected Items: up and down to another Track, left and right by a key step. */
export const editingBindings: readonly Binding[] = [
  ...(['ArrowUp', 'ArrowDown'] as const).map(
    (key, down): Binding => ({ key: `Alt+${key}`, command: 'move', args: { trackDelta: down ? 1 : -1 } }),
  ),
  ...(['ArrowLeft', 'ArrowRight'] as const).flatMap((key, later): Binding[] => {
    const direction = later ? 'later' : 'earlier';
    return [
      { key: `Alt+${key}`, command: 'nudge', args: { direction }, repeat: true },
      { key: `Shift+Alt+${key}`, command: 'nudge', args: { direction, large: true }, repeat: true },
    ];
  }),
  { key: 'Delete', command: 'remove' },
  { key: 'Backspace', command: 'remove' },
  { key: 's', command: 'split', args: {} },
  { key: 'Escape', command: 'cancel' },
];

/** The grab mode. Alt+Enter, because Enter toggles the Selection, as in React Aria. */
export const grabBindings: readonly Binding[] = [
  { key: 'Alt+Enter', command: 'grab', args: {} },
  { key: 'F2', command: 'grab', args: {} },
  { key: 'BracketLeft', command: 'grab', args: { part: 'start' }, when: 'grab' },
  { key: 'BracketRight', command: 'grab', args: { part: 'end' }, when: 'grab' },
  { key: 'Backslash', command: 'grab', args: { part: 'item' }, when: 'grab' },
  ...(['ArrowLeft', 'ArrowRight'] as const).flatMap((key, later): Binding[] => {
    const direction = later ? 'later' : 'earlier';
    return [
      { key, command: 'grabStep', args: { direction }, when: 'grab', repeat: true },
      { key: `Shift+${key}`, command: 'grabStep', args: { direction, large: true }, when: 'grab', repeat: true },
    ];
  }),
  { key: 'ArrowUp', command: 'grabStep', args: { direction: 'up' }, when: 'grab' },
  { key: 'ArrowDown', command: 'grabStep', args: { direction: 'down' }, when: 'grab' },
  { key: 'Enter', command: 'drop', when: 'grab' },
  { key: 'Escape', command: 'cancel', when: 'grab' },
];

/** Space plays or pauses. */
export const playbackBindings: readonly Binding[] = [{ key: 'Space', command: 'togglePlay' }];

/** The Bindings of the default Plugins, in their order. */
export const defaultBindings: readonly Binding[] = [
  ...selectionBindings,
  ...focusBindings,
  ...editingBindings,
  ...grabBindings,
  ...playbackBindings,
];

/** The character of each place on a US keyboard that gives one. */
const US_CHARACTERS: Readonly<Record<string, string>> = {
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
};

function usCharacter(code: string): string | undefined {
  const letterOrDigit = /^(?:Key([A-Z])|Digit(\d))$/.exec(code);
  return letterOrDigit ? (letterOrDigit[1] ?? letterOrDigit[2])?.toLowerCase() : US_CHARACTERS[code];
}

const isPlace = (key: string): boolean => usCharacter(key) !== undefined;

/** One printable character from Space to the tilde. */
const isAscii = (key: string): boolean => key.length === 1 && key >= ' ' && key <= '~';

function sameKey(key: string, press: KeyPress): boolean {
  if (isPlace(key)) {
    return key === press.code;
  }
  if (key.toLowerCase() === press.key.toLowerCase()) {
    return true;
  }
  const typed = press.key === 'Dead' || (press.key.length === 1 && !isAscii(press.key));
  return typed && press.code !== undefined && usCharacter(press.code) === key.toLowerCase();
}

function matches(binding: Binding, press: KeyPress): boolean {
  // The plus sign separates the parts, so a key that is itself a plus is the end of the string.
  const isPlus = binding.key.endsWith('+');
  const parts = (isPlus ? binding.key.slice(0, -1) : binding.key).split('+');
  const last = isPlus ? '+' : (parts.pop() as string);
  const key = last === 'Space' ? ' ' : last;
  // Punctuation and symbols of every script, such as ? or £, and not letters, digits or the space bar.
  // Some layouts need Shift for them, so a symbol that does not name Shift matches either way.
  const symbol = key.length === 1 && /[\p{P}\p{S}]/u.test(key);
  const shift = parts.includes('Shift');
  return (
    sameKey(key, press) &&
    ((symbol && !shift) || shift === press.shift) &&
    parts.includes('Alt') === press.alt &&
    parts.includes('Mod') === press.mod
  );
}

/** The last Binding of the mode with the key of the press, so that a Binding added later wins. */
export function findBinding(
  bindings: readonly Binding[],
  press: KeyPress,
  mode: 'grab' | undefined,
): Binding | undefined {
  return bindings.findLast(binding => binding.when === mode && matches(binding, press));
}
