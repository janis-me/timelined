import type { Item, Track } from '@timelined/react';
import { easedHandles, type Handle } from '../../bezier-editor/math';
import type { RateChange } from '../../lib/demo-clock';

/**
 * An Item of the showreel. `hue` colors a clip and a waveform, `value` is the height of a keyframe from 0 to 1, `look`
 * names the look that the showreel wears while the Playhead is in the Item, and `size` makes it thinner or thicker in
 * its row, so the rows do not look stacked.
 */
export interface ShowItem extends Item {
  hue?: number;
  value?: number;
  handleIn?: Handle;
  handleOut?: Handle;
  look?: string;
  size?: 's' | 'm' | 'l';
}

/** The rows, top to bottom. */
export const tracks: Track[] = [{ id: 'top' }, { id: 'middle' }, { id: 'bottom' }];

/**
 * Where the showreel starts, and where "Play again" starts it, in ms: half a View after 0, so the Playhead starts in
 * the middle of the View, on the title.
 */
export const showStart = 5000;

/** The Item that opens the finale, alone on the middle row, in ms. */
const finaleIntro = { start: 45000 };

/**
 * The finale: more of what the library does, a row each, in small plain Items, after the Item that opens it. Each is
 * as long as its text, all of one height, and the rows start a little apart, so they do not line up.
 */
const finale: { start: number; texts: string[] }[] = [
  {
    start: 47100,
    texts: [
      'Milliseconds or frames',
      'Custom time units',
      'Custom ruler',
      'Track headers',
      'Nested tracks',
      'Overview scrollbar',
      'Zoom to fit',
    ],
  },
  {
    start: 47600,
    texts: [
      'Zoom and pan',
      'Custom commands',
      'Key bindings',
      'Plugins',
      'Undo and redo',
      'Split and delete',
      'Editing rules',
    ],
  },
  {
    start: 47350,
    texts: [
      'Full keyboard control',
      'Screen reader support',
      'Strict TypeScript',
      'Framework-free core',
      'Controlled or uncontrolled',
      'Fast with many items',
      'Bring your own clock',
    ],
  },
];

/** The time of an Item of the finale: enough for its text at the zoom of a wide screen. */
const timeFor = (text: string): number => Math.max(1200, 500 + text.length * 72);

const featureItems = finale.flatMap((row, index) => {
  const trackId = tracks[index]?.id ?? 'middle';
  let at = row.start;
  return row.texts.map((text, position) => {
    const start = at;
    at += timeFor(text) + 300;
    return {
      id: `feature-${index}-${position}`,
      type: 'feature',
      trackId,
      start,
      duration: timeFor(text),
      label: text,
    };
  });
});

/** The end: "...and more!" after the last Item of the finale, and the button to play again beside it, in ms. */
const more = Math.max(...featureItems.map(item => item.start + item.duration)) + 800;
const moreTime = timeFor('...and more!');
const replay = { start: more + moreTime + 400, end: more + moreTime + 400 + 1600 };

/** Where the showreel stops, in ms: between "...and more!" and "Play again", so both are in the middle of the View. */
export const showEnd = Math.round((more + moreTime + replay.start) / 2);

/** The times in ms from which the Item of the customize chapter shows as another kind. */
export const variants: { from: number; name: 'plain' | 'video' | 'audio' | 'custom' }[] = [
  { from: 0, name: 'plain' },
  { from: 10200, name: 'video' },
  { from: 11600, name: 'audio' },
  { from: 13000, name: 'custom' },
];

/**
 * The edits that the editing chapter plays by itself, between two times in ms, through the Preview: a move, a trim of
 * the end and a move to another row. `grip` is where the cursor holds the Item.
 */
export const edits: {
  id: string;
  from: number;
  to: number;
  change: Partial<Pick<ShowItem, 'start' | 'duration' | 'trackId'>>;
  grip: 'middle' | 'end';
}[] = [
  { id: 'take-1', from: 16400, to: 17200, change: { start: 16900 }, grip: 'middle' },
  { id: 'take-2', from: 18000, to: 18700, change: { duration: 3200 }, grip: 'end' },
  { id: 'take-3', from: 20600, to: 21500, change: { start: 21800, trackId: 'middle' }, grip: 'middle' },
];

/**
 * The edits of the keyframes chapter, which the showreel plays by itself as the edits above: a drag of a keyframe up,
 * and a drag of a handle down, which turns the handle on the other side with it.
 */
export const keyframeEdits: {
  id: string;
  from: number;
  to: number;
  change: Pick<ShowItem, 'value' | 'handleIn' | 'handleOut'>;
  grip: 'keyframe' | 'handle';
}[] = [
  { id: 'keyframe-2', from: 26600, to: 27400, change: { value: 0.75 }, grip: 'keyframe' },
  {
    id: 'keyframe-3',
    from: 28100,
    to: 28900,
    change: { handleIn: { dt: -1 / 3, dv: 0.45 }, handleOut: { dt: 1 / 3, dv: -0.45 } },
    grip: 'handle',
  },
];

/** A change of speed from `from` to `to` between two times in ms, in small steps along an ease in and out. */
function ramp(start: number, end: number, from: number, to: number, steps = 12): RateChange[] {
  return Array.from({ length: steps }, (_, step) => {
    const eased = (1 - Math.cos((Math.PI * (step + 1)) / steps)) / 2;
    return { at: (start + ((end - start) * step) / steps) / 1000, rate: from + (to - from) * eased };
  });
}

/**
 * The speed of the Clock, in seconds of the Clock: slower, then faster, for a few seconds each. The way back from fast
 * is long, so it slows down smoothly instead of braking.
 */
export const rates: RateChange[] = [
  ...ramp(33000, 33300, 1, 0.4),
  ...ramp(34100, 34400, 0.4, 1),
  ...ramp(34700, 35000, 1, 3),
  ...ramp(36400, 38200, 3, 1, 36),
];

/** The times in ms and the heights of the keyframes. */
const keyframes: [at: number, value: number][] = [
  [25400, 0.25],
  [26900, 0.85],
  [28400, 0.3],
  [29900, 0.9],
  [31400, 0.2],
];

type Extra = Pick<ShowItem, 'hue' | 'look' | 'size'>;

function span(
  id: string,
  type: string,
  trackId: string,
  start: number,
  end: number,
  label: string,
  extra: Extra = {},
): ShowItem {
  return { id, type, trackId, start, duration: end - start, label, ...extra };
}

function point(id: string, type: string, trackId: string, start: number, label: string, value?: number): ShowItem {
  return { id, type, trackId, start, label, ...(value === undefined ? {} : { value }) };
}

export const items: ShowItem[] = [
  // The title, alone and in the middle of the first View.
  span('title', 'title', 'middle', 3300, 6700, 'This is timelined!', { size: 'l' }),
  // One Item, shown as one kind after another, with the copy in it.
  span('morph', 'morph', 'middle', 9200, 14600, 'Customize items, tracks... everything', { size: 'l' }),
  // Editing, which the edits above play by themselves. The copy runs through the Items they edit.
  span('take-1', 'clip', 'middle', 16200, 17800, 'Supports editing,', { hue: 165 }),
  span('take-2', 'clip', 'bottom', 17800, 20200, 'snapping and more out of the box', { hue: 45 }),
  span('take-3', 'clip', 'top', 21400, 23000, 'Try it live', { hue: 265 }),
  // Items of other kinds: keyframes with the curve through them, and markers that say what they are.
  span('curve', 'curve', 'middle', 25000, 32000, 'Curve'),
  ...keyframes.map(([at, value], index) => ({
    ...point(`keyframe-${index}`, 'keyframe', 'middle', at, `Keyframe ${index + 1}`, value),
    ...easedHandles(keyframes.length, index),
  })),
  point('marker-anything', 'marker', 'bottom', 25000, 'Items can be anything:'),
  point('marker-markers', 'marker', 'bottom', 26900, 'markers,'),
  point('marker-keyframes', 'marker', 'bottom', 28300, 'keyframes,'),
  point('marker-more', 'marker', 'bottom', 29900, 'videos, animations...'),
  // Speed: slower, then faster.
  span('slow', 'clip', 'top', 33000, 34400, 'It can slow down', { hue: 155 }),
  span('fast', 'clip', 'middle', 34700, 37900, '...and speed up', { hue: 285 }),
  // Looks: each clip puts on its look while the Playhead is in it.
  span('look-paper', 'clip', 'middle', 38400, 40400, 'Use style presets', { hue: 35, look: 'paper' }),
  span('look-shadcn', 'clip', 'middle', 40400, 42400, 'like shadcn', { hue: 240, look: 'shadcn' }),
  span('look-blueprint', 'clip', 'middle', 42400, 44400, 'or style it yourself!', { hue: 210, look: 'blueprint' }),
  span('sound-looks', 'sound', 'bottom', 38900, 44000, 'theme.wav', { hue: 250, size: 's' }),
  // The finale, and then it loops.
  span(
    'finale',
    'feature',
    'middle',
    finaleIntro.start,
    finaleIntro.start + timeFor('It also supports...'),
    'It also supports...',
  ),
  ...featureItems,
  // The end: the showreel stops here, and the button starts it again.
  span('more', 'feature', 'middle', more, more + moreTime, '...and more!'),
  span('replay', 'replay', 'middle', replay.start, replay.end, 'Play again'),
];
