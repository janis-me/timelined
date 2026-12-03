/**
 * The math of the bezier editor: keyframes with a value and a handle on each side, and the cubic curve through them,
 * a function of time as in an animation editor. Framework-free, for a Plugin of its own later.
 */

/**
 * A handle of a keyframe, from the keyframe. `dt` is a share of the time to the neighbour on its side, from 0 to 1
 * (negative for `handleIn`), as the influence of an animation editor: a handle grows and shrinks with its segment, so
 * moving a keyframe keeps the shape of the curve. `dv` is in value units.
 */
export interface Handle {
  dt: number;
  dv: number;
}

/** A keyframe as the curve needs it. `handleIn` is on the earlier side, `handleOut` on the later one. */
export interface CurveKeyframe {
  start: number;
  value?: number;
  handleIn?: Handle;
  handleOut?: Handle;
}

/** A point of the curve: a time and a value. */
export interface CurvePoint {
  time: number;
  value: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

/**
 * The four control points of the segment from `from` to `to`. A handle reaches no further in time than the other
 * keyframe, so the time only grows along the segment and each time has one value.
 */
export function segmentOf(from: CurveKeyframe, to: CurveKeyframe): [CurvePoint, CurvePoint, CurvePoint, CurvePoint] {
  const gap = to.start - from.start;
  const out = from.handleOut ?? { dt: 0, dv: 0 };
  const into = to.handleIn ?? { dt: 0, dv: 0 };
  const v0 = from.value ?? 0;
  const v1 = to.value ?? 0;
  return [
    { time: from.start, value: v0 },
    { time: from.start + clamp(out.dt, 0, 1) * gap, value: v0 + out.dv },
    { time: to.start + clamp(into.dt, -1, 0) * gap, value: v1 + into.dv },
    { time: to.start, value: v1 },
  ];
}

function cubic(a: number, b: number, c: number, d: number, s: number): number {
  const r = 1 - s;
  return r * r * r * a + 3 * r * r * s * b + 3 * r * s * s * c + s * s * s * d;
}

/** The value of the curve at `time`: flat before the first keyframe and after the last. Keyframes in time order. */
export function valueAt(keyframes: readonly CurveKeyframe[], time: number): number {
  const next = keyframes.findIndex(keyframe => keyframe.start > time);
  const after = keyframes[next];
  const before = keyframes[next === -1 ? keyframes.length - 1 : next - 1];
  if (!before) {
    return after?.value ?? 0;
  }
  if (!after) {
    return before.value ?? 0;
  }
  const [p0, p1, p2, p3] = segmentOf(before, after);
  // The share along the segment whose time is `time`, by halving: the time only grows along it.
  let low = 0;
  let high = 1;
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2;
    if (cubic(p0.time, p1.time, p2.time, p3.time, middle) < time) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return cubic(p0.value, p1.value, p2.value, p3.value, (low + high) / 2);
}

/** The SVG path of the curve, from `x` and `y` of a point: flat to the edges before the first and after the last. */
export function pathOf(
  keyframes: readonly CurveKeyframe[],
  x: (time: number) => number,
  y: (value: number) => number,
  edges: { start: number; end: number },
): string {
  const first = keyframes[0];
  const last = keyframes.at(-1);
  if (!first || !last) {
    return '';
  }
  const parts = [`M ${x(edges.start)} ${y(first.value ?? 0)}`, `L ${x(first.start)} ${y(first.value ?? 0)}`];
  for (let index = 1; index < keyframes.length; index++) {
    const from = keyframes[index - 1];
    const to = keyframes[index];
    if (from && to) {
      const [, p1, p2, p3] = segmentOf(from, to);
      parts.push(`C ${x(p1.time)} ${y(p1.value)} ${x(p2.time)} ${y(p2.value)} ${x(p3.time)} ${y(p3.value)}`);
    }
  }
  parts.push(`L ${x(edges.end)} ${y(last.value ?? 0)}`);
  return parts.join(' ');
}

/**
 * The handles of a keyframe after a drag of one of them to `time` and `value`, absolute. The dragged one stays on its
 * side of the keyframe and within the time to its neighbour; the other one turns with it, so the curve stays smooth
 * through the keyframe, and keeps its length in time. `gaps` are the times to the neighbours.
 */
export function dragHandle(
  keyframe: CurveKeyframe,
  side: 'in' | 'out',
  point: CurvePoint,
  gaps: { before: number; after: number },
): Pick<CurveKeyframe, 'handleIn' | 'handleOut'> {
  const gap = side === 'in' ? gaps.before : gaps.after;
  const otherGap = side === 'in' ? gaps.after : gaps.before;
  if (gap <= 0) {
    return {};
  }
  const share = (point.time - keyframe.start) / gap;
  const dragged = {
    dt: side === 'in' ? clamp(share, -1, -0.01) : clamp(share, 0.01, 1),
    dv: point.value - (keyframe.value ?? 0),
  };
  // The slope in value per time unit, which the other handle takes on, with its own length.
  const slope = dragged.dv / (dragged.dt * gap);
  const other = side === 'in' ? keyframe.handleOut : keyframe.handleIn;
  const turned = other && otherGap > 0 ? { dt: other.dt, dv: slope * other.dt * otherGap } : undefined;
  return side === 'in'
    ? { handleIn: dragged, ...(turned ? { handleOut: turned } : {}) }
    : { handleOut: dragged, ...(turned ? { handleIn: turned } : {}) };
}

/** Handles that ease in and out of each keyframe: flat, a third of the way to the neighbour on each side. */
export function easedHandles(count: number, index: number): Pick<CurveKeyframe, 'handleIn' | 'handleOut'> {
  return {
    ...(index > 0 ? { handleIn: { dt: -1 / 3, dv: 0 } } : {}),
    ...(index < count - 1 ? { handleOut: { dt: 1 / 3, dv: 0 } } : {}),
  };
}
