import { checkAtMost, checkFinite, checkPositive, checkPositiveInteger } from './check';
import { TimelinedError } from './errors';

/** A line of the grid of a Ruler. */
export interface Tick {
  time: number;
  /** A major tick has a label, a minor one does not. */
  level: 'major' | 'minor';
  /** Only on a major tick. */
  label?: string;
}

/** What `TimeModel.ticks` gets. */
export interface TickRequest {
  /** The range of times to return ticks for, both ends included. */
  start: number;
  end: number;
  /** Px per time unit. */
  zoom: number;
  /** The smallest distance between two ticks, in px. */
  minTickPx: number;
  /** The smallest distance between two major ticks, in px. */
  minLabelPx: number;
}

/** Defines the unit of the times of a Timeline, and how they show on a Ruler. */
export interface TimeModel {
  /** The ticks of a range of times, in time order, no closer to each other than the request allows. */
  ticks(request: TickRequest): Tick[];
  /** `time` is a whole number, as every stored time is. */
  format(time: number): string;
  /** A time in real seconds, for the Clock. */
  toSeconds(time: number): number;
  /** The time of real seconds. It has fractions: the Clock is not held to whole times. */
  fromSeconds(seconds: number): number;
  /** Fixed steps for keys, in time units. Without them a View steps from one line of its grid to the next. */
  readonly steps?: { small: number; large: number } | undefined;
}

/** A request for more ticks than this is a mistake, as a wrong range or zoom, and throws. */
const MAX_TICKS = 10_000;

/** The steps between two ticks, in seconds, that read well on a clock. */
const SECONDS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21_600, 43_200, 86_400];

/** The smallest step of the ladder that is enough, or else ten times its largest step, as often as needed. */
function stepFor(ladder: readonly number[], isEnough: (step: number) => boolean): number {
  let step = ladder.find(isEnough) ?? (ladder.at(-1) as number) * 10;
  while (!isEnough(step) && Number.isFinite(step)) {
    step *= 10;
  }
  if (!Number.isFinite(step)) {
    throw new TimelinedError('invalid-argument', 'The zoom is too small for any distance between two ticks.');
  }
  return step;
}

/**
 * Ticks from a ladder of allowed steps, in ascending order. A tick is a whole multiple of its step,
 * so the times do not drift. `label` gets the major step, to leave out what does not change between labels.
 */
function ticksFromLadder(
  ladder: readonly number[],
  { start, end, zoom, minTickPx, minLabelPx }: TickRequest,
  label: (time: number, majorStep: number) => string,
): Tick[] {
  checkFinite('The start of the ticks', start);
  checkFinite('The end of the ticks', end);
  checkAtMost('The start of the ticks', start, 'their end', end);
  checkPositive('The zoom of the ticks', zoom);
  checkPositive('minTickPx', minTickPx);
  checkPositive('minLabelPx', minLabelPx);
  const step = stepFor(ladder, candidate => candidate * zoom >= minTickPx);
  const majorStep = stepFor(ladder, candidate => candidate * zoom >= minLabelPx && candidate % step === 0);

  const first = Math.ceil(start / step);
  const last = Math.floor(end / step);
  if (last - first >= MAX_TICKS) {
    throw new TimelinedError(
      'too-many-ticks',
      `A request for ${last - first + 1} ticks: more than ${MAX_TICKS} means a wrong range, zoom or distance.`,
    );
  }

  const ticks: Tick[] = [];
  for (let index = first; index <= last; index++) {
    // Adding 0 turns -0 into 0.
    const time = index * step + 0;
    ticks.push(
      time % majorStep === 0 ? { time, level: 'major', label: label(time, majorStep) } : { time, level: 'minor' },
    );
  }
  return ticks;
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/** `m:ss` or, from one hour on, `h:mm:ss`. */
function clock(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${minutes}:${pad(seconds % 60)}`;
}

/** One unit is one millisecond. Labels are like `0:05.250`. */
export function milliseconds(): TimeModel {
  const format = (time: number, withMilliseconds = true): string => {
    const absolute = Math.abs(time);
    const text = clock(Math.floor(absolute / 1000));
    return `${time < 0 ? '-' : ''}${text}${withMilliseconds ? `.${pad(absolute % 1000, 3)}` : ''}`;
  };
  const ladder = [1, 2, 5, 10, 20, 50, 100, 200, 500, ...SECONDS.map(seconds => seconds * 1000)];
  return {
    ticks: request => ticksFromLadder(ladder, request, (time, majorStep) => format(time, majorStep % 1000 !== 0)),
    format: time => format(time),
    toSeconds: time => time / 1000,
    fromSeconds: seconds => seconds * 1000,
  };
}

/** One unit is one frame. Labels are timecodes like `0:01:02:15`. `fps` is a whole number: 30 for 29.97. */
export function frames({ fps }: { fps: number }): TimeModel {
  checkPositiveInteger('fps', fps);
  const format = (time: number): string => {
    const absolute = Math.abs(time);
    const seconds = Math.floor(absolute / fps);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    return `${time < 0 ? '-' : ''}${hours}:${pad(minutes)}:${pad(seconds % 60)}:${pad(absolute % fps)}`;
  };
  const divisors = Array.from({ length: fps - 1 }, (_, index) => index + 1).filter(step => fps % step === 0);
  const ladder = [...divisors, ...SECONDS.map(seconds => seconds * fps)];
  return {
    // As video editors: one frame, and ten as a large step.
    steps: { small: 1, large: 10 },
    ticks: request => ticksFromLadder(ladder, request, format),
    format,
    toSeconds: time => time / fps,
    fromSeconds: seconds => seconds * fps,
  };
}
