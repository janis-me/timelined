import type { CommandCall } from './commands';
import type { TimelineInstance } from './timeline';
import type { View } from './view';

/** What the mode of a Binding gets to decide whether it is active: the Timeline and the View of the key. */
export interface KeyModeContext {
  timeline: TimelineInstance;
  view: View;
}

/**
 * A state in which some Bindings apply, such as the grab mode or a tool of the app. The Plugin or the app that owns
 * the state makes the mode, and its Bindings name it in `when`. `active` is read on each key press.
 *
 * While an exclusive mode is active it has the keys: only the Bindings with that mode in `when` apply, and a key it
 * does not bind goes to the page, never to another Binding of the Timeline. With two exclusive modes active, the one of
 * the later Binding in the list has the keys.
 *
 * A mode is compared by identity, so make it once, not in a render. `active` runs on key presses, an exclusive one on
 * every press, so it must be cheap and change nothing; an error in it goes to the caller of the key input, as one in a
 * Command does. The context only grows.
 */
export interface KeyMode {
  active(context: KeyModeContext): boolean;
  exclusive?: boolean | undefined;
}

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
 *
 * A Binding with a mode in `when` applies only while that mode is active. One without applies while no exclusive mode
 * is active.
 */
export type Binding = CommandCall & {
  key: string;
  /** The mode it applies in. */
  when?: KeyMode | undefined;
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

/** The grab mode: on while keys have grabbed a part of the selected Items. It has the keys while it is on. */
export const grabMode: KeyMode = { active: ({ timeline }) => timeline.state.grab.get() !== null, exclusive: true };

/** The grab mode. Alt+Enter, because Enter toggles the Selection, as in React Aria. */
export const grabBindings: readonly Binding[] = [
  { key: 'Alt+Enter', command: 'grab', args: {} },
  { key: 'F2', command: 'grab', args: {} },
  { key: 'BracketLeft', command: 'grab', args: { part: 'start' }, when: grabMode },
  { key: 'BracketRight', command: 'grab', args: { part: 'end' }, when: grabMode },
  { key: 'Backslash', command: 'grab', args: { part: 'item' }, when: grabMode },
  ...(['ArrowLeft', 'ArrowRight'] as const).flatMap((key, later): Binding[] => {
    const direction = later ? 'later' : 'earlier';
    return [
      { key, command: 'grabStep', args: { direction }, when: grabMode, repeat: true },
      { key: `Shift+${key}`, command: 'grabStep', args: { direction, large: true }, when: grabMode, repeat: true },
    ];
  }),
  { key: 'ArrowUp', command: 'grabStep', args: { direction: 'up' }, when: grabMode },
  { key: 'ArrowDown', command: 'grabStep', args: { direction: 'down' }, when: grabMode },
  { key: 'Enter', command: 'drop', when: grabMode },
  { key: 'Escape', command: 'cancel', when: grabMode },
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

/**
 * The last Binding that applies now and has the key of the press, so that a Binding added later wins. Each mode is
 * asked once per press.
 */
export function findBinding(
  bindings: readonly Binding[],
  press: KeyPress,
  context: KeyModeContext,
  usable: (binding: Binding) => boolean = () => true,
): Binding | undefined {
  const asked = new Map<KeyMode, boolean>();
  const isActive = (mode: KeyMode): boolean => {
    let active = asked.get(mode);
    if (active === undefined) {
      active = mode.active(context);
      asked.set(mode, active);
    }
    return active;
  };
  // From every Binding, also one that is not usable: an exclusive mode has the keys it does not bind too.
  const claim = bindings.findLast(({ when }) => when?.exclusive && isActive(when))?.when;
  const applies = ({ when }: Binding): boolean =>
    claim ? when === claim : when === undefined || (!when.exclusive && isActive(when));
  // A mode that is not exclusive is asked only for a key that its Binding has.
  return bindings.findLast(binding => matches(binding, press) && usable(binding) && applies(binding));
}
