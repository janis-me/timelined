import {
  type Item,
  Timeline,
  type TimelineInstance,
  useItems,
  usePreviewItem,
  useSelection,
  useTimeline,
  useValue,
  useView,
} from '@timelined/react';
import { type CSSProperties, createContext, type ReactNode, use, useEffect, useMemo, useRef } from 'react';
import { useEveryFrame } from '../lib/use-every-frame';
import { type CurveKeyframe, dragHandle, type Handle, pathOf, segmentOf, valueAt } from './math';

/** A keyframe Item: a Point with a value from 0 to 1 and its handles. */
export interface BezierKeyframeItem extends Item, CurveKeyframe {}

/** The types of the Items that make up a curve: the keyframes, and the span Item that draws the curve through them. */
export interface BezierEditorOptions {
  keyframeType: string;
  curveType: string;
  /** The least time between two keyframes, in time units: a drag stops there. 1 without it. */
  minGap?: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

/** Selects the keyframe with the `select` Command of the selection Plugin, which a Timeline without it does not run. */
function selectOnly(timeline: TimelineInstance<BezierKeyframeItem>, id: string): void {
  timeline.run<{ select: { ids: readonly string[] } }>({ command: 'select', args: { ids: [id] } });
}

/** Whether a Transaction writer can write this patch of a keyframe: the keys it has. */
type KeyframePatch = Partial<Pick<BezierKeyframeItem, 'start' | 'value' | 'handleIn' | 'handleOut'>>;

/** What a drag of a keyframe or of a handle needs: the Timeline, the View and how far the drag may go. */
interface DragContext {
  timeline: TimelineInstance<BezierKeyframeItem>;
  view: ReturnType<typeof useView>;
}

/**
 * Drags with the pointer from a press on `element`, outside the input of the View: the input events of the View carry
 * no height, which a value needs. The press does not reach the Root. Each move writes a Preview of `patch`, the drop
 * commits it as one Transaction, a lost pointer drops it.
 */
function dragFrom(
  event: PointerEvent,
  element: HTMLElement,
  { timeline }: DragContext,
  id: string,
  patch: (at: PointerEvent) => KeyframePatch,
): void {
  event.stopPropagation();
  event.preventDefault();
  element.setPointerCapture(event.pointerId);
  const move = (at: PointerEvent): void => {
    const change = patch(at);
    timeline.setPreview({ ids: [id], write: tx => tx.updateItem(id, change) });
  };
  const finish = (commit: boolean) => (): void => {
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerup', drop);
    element.removeEventListener('lostpointercapture', lose);
    if (commit) {
      timeline.commitPreview();
    } else {
      timeline.setPreview(null);
    }
  };
  const drop = finish(true);
  const lose = finish(false);
  element.addEventListener('pointermove', move);
  element.addEventListener('pointerup', drop);
  element.addEventListener('lostpointercapture', lose);
}

type Options = Required<BezierEditorOptions>;

/**
 * The options of the bezier editor for the Items below it, as a context: the item components are rendered by the
 * Root. Without one, keyframes are of type `keyframe` and curves of type `curve`.
 */
const BezierOptions = createContext<Options>({ keyframeType: 'keyframe', curveType: 'curve', minGap: 1 });

/**
 * The bezier editor for the Root inside it: `BezierKeyframe` and `BezierCurve` are its item components. Both follow a
 * drag through the Preview, and each drop is one step of undo.
 */
export function BezierEditor({
  keyframeType = 'keyframe',
  curveType = 'curve',
  minGap = 1,
  children,
}: Partial<BezierEditorOptions> & { children: ReactNode }) {
  const options = useMemo(() => ({ keyframeType, curveType, minGap }), [keyframeType, curveType, minGap]);
  return <BezierOptions value={options}>{children}</BezierOptions>;
}

/** The curve that a keyframe belongs to: the curve Item on its Track whose time holds it. */
function curveOf(
  { curveType }: Options,
  timeline: TimelineInstance<BezierKeyframeItem>,
  keyframe: Item,
): Item | undefined {
  return [...timeline.state.items.get().values()].find(
    item =>
      item.type === curveType &&
      item.trackId === keyframe.trackId &&
      item.start <= keyframe.start &&
      keyframe.start <= item.start + (item.duration ?? 0),
  );
}

/** The keyframes of `curve` as they are committed, in time order. */
function keyframesOf(
  { keyframeType }: Options,
  timeline: TimelineInstance<BezierKeyframeItem>,
  curve: Item,
): BezierKeyframeItem[] {
  const end = curve.start + (curve.duration ?? 0);
  return [...timeline.state.items.get().values()]
    .filter(
      item =>
        item.type === keyframeType && item.trackId === curve.trackId && item.start >= curve.start && item.start <= end,
    )
    .sort((a, b) => a.start - b.start);
}

/** How far a keyframe may go in time: to its neighbours, less `minGap`, and within its curve. */
function rangeOf(
  options: Options,
  timeline: TimelineInstance<BezierKeyframeItem>,
  keyframe: BezierKeyframeItem,
): { min: number; max: number } {
  const { minGap } = options;
  const curve = curveOf(options, timeline, keyframe);
  if (!curve) {
    return { min: keyframe.start, max: keyframe.start };
  }
  const list = keyframesOf(options, timeline, curve);
  const index = list.findIndex(each => each.id === keyframe.id);
  const before = list[index - 1];
  const after = list[index + 1];
  return {
    min: before ? before.start + minGap : curve.start,
    max: after ? after.start - minGap : curve.start + (curve.duration ?? 0),
  };
}

/** A keyframe: a diamond at its value, which drags in time and in value and stops at its neighbours. */
export function BezierKeyframe({ item }: { item: BezierKeyframeItem }) {
  const options = use(BezierOptions);
  const timeline = useTimeline<TimelineInstance<BezierKeyframeItem>>();
  const view = useView();
  const shown = usePreviewItem<BezierKeyframeItem>(item.id) ?? item;
  const diamond = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = diamond.current;
    if (!element) {
      return;
    }
    const press = (event: PointerEvent): void => {
      const lane = element.closest('[data-timelined="track-lane"]');
      const box = element.closest('[data-timelined="item"]')?.getBoundingClientRect();
      const committed = timeline.state.items.get().get(item.id);
      if (event.button !== 0 || !lane || !box || !committed) {
        return;
      }
      selectOnly(timeline, item.id);
      const { min, max } = rangeOf(options, timeline, committed);
      dragFrom(event, element, { timeline, view }, item.id, at => ({
        // It stops at its neighbours: the order of the keyframes stays as it is.
        start: clamp(Math.round(view.pxToTime(at.clientX - lane.getBoundingClientRect().left)), min, max),
        value: clamp(1 - (at.clientY - box.top) / box.height, 0, 1),
      }));
      // The press did not reach the Root, which would focus the Item: keys such as undo need the focus in it.
      element.closest<HTMLElement>('[data-timelined="item"]')?.focus({ preventScroll: true });
    };
    element.addEventListener('pointerdown', press);
    return () => element.removeEventListener('pointerdown', press);
  }, [item.id, options, timeline, view]);
  return (
    <Timeline.Item className="bezier-keyframe" style={{ '--value': shown.value ?? 0 } as CSSProperties}>
      <span ref={diamond} className="bezier-diamond" />
    </Timeline.Item>
  );
}

/** The keyframes of `curve`, as they are or as a drag would leave them, in time order. */
function useKeyframes(curve: Item): BezierKeyframeItem[] {
  const { keyframeType } = use(BezierOptions);
  const timeline = useTimeline<TimelineInstance<BezierKeyframeItem>>();
  const all = useItems<BezierKeyframeItem>();
  const preview = useValue(timeline.state.preview);
  const end = curve.start + (curve.duration ?? 0);
  return [...all.values()]
    .map(each => preview?.items.get(each.id) ?? each)
    .filter(
      each =>
        each.type === keyframeType && each.trackId === curve.trackId && each.start >= curve.start && each.start <= end,
    )
    .sort((a, b) => a.start - b.start);
}

/**
 * The curve: a span Item that draws the curve through the keyframes on its Track within its time, with a handle on
 * each side of each keyframe, and a dot that rides the curve at the Playhead.
 */
export function BezierCurve({ item }: { item: BezierKeyframeItem }) {
  const options = use(BezierOptions);
  const timeline = useTimeline<TimelineInstance<BezierKeyframeItem>>();
  const view = useView();
  const keyframes = useKeyframes(item);
  const selected = new Set(useSelection().ids);
  const duration = item.duration || 1;
  const x = (time: number): number => ((time - item.start) / duration) * 100;
  const y = (value: number): number => (1 - value) * 100;
  const path = pathOf(keyframes, x, y, { start: item.start, end: item.start + duration });

  // The handles, where the curve uses them: clamped to the time of the neighbour.
  const handles = keyframes.flatMap((keyframe, index) => {
    const before = keyframes[index - 1];
    const after = keyframes[index + 1];
    const out: { id: string; side: 'in' | 'out'; at: Handle; from: BezierKeyframeItem }[] = [];
    if (before && keyframe.handleIn) {
      const [, , p2] = segmentOf(before, keyframe);
      out.push({ id: keyframe.id, side: 'in', at: { dt: p2.time, dv: p2.value }, from: keyframe });
    }
    if (after && keyframe.handleOut) {
      const [, p1] = segmentOf(keyframe, after);
      out.push({ id: keyframe.id, side: 'out', at: { dt: p1.time, dv: p1.value }, from: keyframe });
    }
    return out;
  });

  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const curve = element.current;
    if (!curve) {
      return;
    }
    // One listener for every handle: a press on a handle drags it.
    const press = (event: PointerEvent): void => {
      const knob = (event.target as HTMLElement).closest<HTMLElement>('[data-handle]');
      const lane = curve.closest('[data-timelined="track-lane"]');
      const id = knob?.dataset.keyframe;
      const side = knob?.dataset.handle as 'in' | 'out' | undefined;
      const committed = id ? timeline.state.items.get().get(id) : undefined;
      const committedCurve = timeline.state.items.get().get(item.id);
      if (event.button !== 0 || !knob || !lane || !id || !side || !committed || !committedCurve) {
        return;
      }
      const list = keyframesOf(options, timeline, committedCurve);
      const index = list.findIndex(each => each.id === id);
      const gaps = {
        before: committed.start - (list[index - 1]?.start ?? committed.start),
        after: (list[index + 1]?.start ?? committed.start) - committed.start,
      };
      selectOnly(timeline, id);
      dragFrom(event, knob, { timeline, view }, id, at => {
        const box = curve.getBoundingClientRect();
        const time = view.pxToTime(at.clientX - lane.getBoundingClientRect().left);
        const value = 1 - (at.clientY - box.top) / box.height;
        return dragHandle(committed, side, { time, value }, gaps);
      });
    };
    curve.addEventListener('pointerdown', press);
    return () => curve.removeEventListener('pointerdown', press);
  }, [item.id, options, timeline, view]);

  const dot = useRef<HTMLSpanElement>(null);
  useEveryFrame(each => {
    const time = each.now();
    if (dot.current) {
      dot.current.toggleAttribute('hidden', time < item.start || time > item.start + duration);
      dot.current.style.left = `${x(time)}%`;
      dot.current.style.top = `${y(valueAt(keyframes, time))}%`;
    }
  });

  return (
    <Timeline.Item ref={element} className="bezier-curve">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path className="bezier-fill" d={`${path} L 100 100 L 0 100 Z`} />
        <path className="bezier-line" d={path} vectorEffect="non-scaling-stroke" />
        {handles.map(handle => (
          <line
            key={`${handle.id}-${handle.side}`}
            className="bezier-arm"
            data-selected={selected.has(handle.id) ? '' : undefined}
            x1={x(handle.from.start)}
            y1={y(handle.from.value ?? 0)}
            x2={x(handle.at.dt)}
            y2={y(handle.at.dv)}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {handles.map(handle => (
        <span
          key={`${handle.id}-${handle.side}`}
          className="bezier-handle"
          data-keyframe={handle.id}
          data-handle={handle.side}
          data-selected={selected.has(handle.id) ? '' : undefined}
          style={{ left: `${x(handle.at.dt)}%`, top: `${y(handle.at.dv)}%` }}
        />
      ))}
      <span ref={dot} className="bezier-dot" hidden />
    </Timeline.Item>
  );
}
