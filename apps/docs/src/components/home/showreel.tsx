import {
  type CommandsOf,
  Timeline,
  type TimelineInstance,
  type TransactionWriter,
  useItems,
  useTimeline,
  useValue,
  useView,
  type View,
} from '@timelined/react';
import { historyPlugin, playbackPlugin } from '@timelined/react/plugins';
import { editorPreset } from '@timelined/react/presets';
import {
  type CSSProperties,
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { BezierCurve, BezierEditor, BezierKeyframe } from '../../bezier-editor/editor';
import type { Handle } from '../../bezier-editor/math';
import { createDemoClock, type DemoClock } from '../../lib/demo-clock';
import { useAutoplay } from '../../lib/use-autoplay';
import { useEveryFrame } from '../../lib/use-every-frame';
import {
  edits,
  items,
  keyframeEdits,
  rates,
  type ShowItem,
  showEnd,
  showStart,
  tracks,
  variants,
} from './showreel-data';

// Made once, outside of a render: new Plugin objects would set up again. A press does not pause: it is a showreel.
const plugins = [...editorPreset({ playback: playbackPlugin({ pauseOnPress: false }) }), historyPlugin()];

type ShowTimeline = TimelineInstance<ShowItem, CommandsOf<typeof plugins>>;

/** The curve is drawn from the keyframes and is not edited itself. */
const fixed = { selectable: false, movable: false, resizable: 'none', removable: false, splittable: false } as const;
const itemTypes = { curve: { options: fixed }, replay: { options: fixed } } as const;

/** Plays the showreel from the start again, as the button at its end does, and Play once it has ended. */
function playAgain(timeline: TimelineInstance): void {
  timeline.clock.seek(timeline.timeModel.toSeconds(showStart));
  timeline.clock.play();
}

/** Room after the end, in ms, so the View can keep the Playhead in the middle up to the end of the loop. */
const followRoom = 8000;

/** What every Item has on its element: its id, for the cursor of the edits, and its size. */
function shared(item: ShowItem): Record<string, string> {
  return { 'data-id': item.id, 'data-size': item.size ?? 'm' };
}

/** The title at the start: a plain Item, alone in the middle of the first View. */
function Title({ item }: { item: ShowItem }) {
  return (
    <Timeline.Item className="showreel-title" {...shared(item)}>
      <Timeline.ResizeHandle edge="start" />
      <span className="showreel-name">{item.label}</span>
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

/**
 * The button at the end, in an Item that does not move: it plays the showreel again. Its press does not reach the
 * Root, which would take it for the start of a drag.
 */
function Replay({ item }: { item: ShowItem }) {
  const timeline = useTimeline();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = button.current;
    const keep = (event: PointerEvent): void => event.stopPropagation();
    element?.addEventListener('pointerdown', keep);
    return () => element?.removeEventListener('pointerdown', keep);
  }, []);
  return (
    <Timeline.Item className="showreel-replay" {...shared(item)}>
      <button ref={button} type="button" onClick={() => playAgain(timeline)}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 2.5a5.5 5.5 0 1 1-5.2 3.7l1.9.6A3.5 3.5 0 1 0 8 4.5V7L4 3.5 8 0z" fill="currentColor" />
        </svg>
        {item.label}
      </button>
    </Timeline.Item>
  );
}

/** An Item of the finale: a plain Item as the title, the same height on every row. */
function Feature({ item }: { item: ShowItem }) {
  return (
    <Timeline.Item className="showreel-title showreel-feature" {...shared(item)}>
      <Timeline.ResizeHandle edge="start" />
      <span className="showreel-name">{item.label}</span>
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

/** A video clip: its name over a gradient in its hue. */
function Clip({ item }: { item: ShowItem }) {
  return (
    <Timeline.Item className="showreel-clip" style={{ '--hue': item.hue } as CSSProperties} {...shared(item)}>
      <Timeline.ResizeHandle edge="start" />
      <span className="showreel-name">{item.label}</span>
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

/**
 * The bars of a waveform, the same for an id in every render: noise from the id, shaped by two slow swells, so it
 * rises and falls like a voice or a song.
 */
function bars(id: string, count: number): number[] {
  let seed = [...id].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 2147483647, 7);
  const phase = seed % 13;
  return Array.from({ length: count }, (_, index) => {
    seed = (seed * 48271) % 2147483647;
    const noise = seed / 2147483647;
    const swell = (0.6 + 0.4 * Math.sin(index * 0.031 + phase)) * (0.55 + 0.45 * Math.sin(index * 0.17 + phase * 2));
    return 6 + 88 * swell * (0.3 + 0.7 * noise);
  });
}

/** A waveform, a bar for every 60 ms, which stretches with the zoom. */
function Wave({ id, duration }: { id: string; duration: number }) {
  const heights = bars(id, Math.max(1, Math.round(duration / 60)));
  return (
    <svg className="showreel-wave" viewBox={`0 0 ${heights.length} 100`} preserveAspectRatio="none" aria-hidden="true">
      {heights.map((height, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the bars are a fixed list for the Item, in time order.
        <rect key={index} x={index + 0.25} y={(100 - height) / 2} width={0.5} height={height} />
      ))}
    </svg>
  );
}

/** An audio clip: its name over its waveform. */
function Sound({ item }: { item: ShowItem }) {
  return (
    <Timeline.Item className="showreel-sound" style={{ '--hue': item.hue } as CSSProperties} {...shared(item)}>
      <Timeline.ResizeHandle edge="start" />
      <Wave id={item.id} duration={item.duration ?? 0} />
      <span className="showreel-name">{item.label}</span>
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

/**
 * One Item that shows as one kind after another while the Playhead goes over it: a plain Item, a video clip, a
 * waveform, a component of its own. Each kind is a layer, and `data-variant` fades one in: the same Item, rendered as
 * the app likes.
 */
function Morph({ item }: { item: ShowItem }) {
  const element = useRef<HTMLDivElement>(null);
  useEveryFrame(timeline => {
    const time = timeline.now();
    const variant = variants.findLast(each => each.from <= time)?.name ?? 'plain';
    if (element.current && element.current.dataset.variant !== variant) {
      element.current.dataset.variant = variant;
    }
  });
  return (
    <Timeline.Item ref={element} className="showreel-morph" data-variant="plain" {...shared(item)}>
      <Timeline.ResizeHandle edge="start" />
      <span className="showreel-layer" data-layer="plain">
        <span className="showreel-name">{item.label}</span>
      </span>
      <span className="showreel-layer" data-layer="video">
        <span className="showreel-name">...as a video clip</span>
      </span>
      <span className="showreel-layer" data-layer="audio">
        <Wave id={item.id} duration={item.duration ?? 0} />
        <span className="showreel-name">...as a waveform</span>
      </span>
      <span className="showreel-layer" data-layer="custom">
        <span className="showreel-name">...or your own component</span>
      </span>
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

/** A marker: a Point Item, a thin line with its name. */
function Marker({ item }: { item: ShowItem }) {
  // The time to the next marker on the row: the name gets no wider than that, at the zoom in `--zoom` of the Root.
  const all = useItems<ShowItem>();
  const next = [...all.values()]
    .filter(other => other.type === 'marker' && other.trackId === item.trackId && other.start > item.start)
    .reduce((nearest, other) => Math.min(nearest, other.start), Number.POSITIVE_INFINITY);
  const room = Number.isFinite(next) ? { '--room': next - item.start } : {};
  return (
    <Timeline.Item className="showreel-marker" style={room as CSSProperties} {...shared(item)}>
      <span className="showreel-marker-name">{item.label}</span>
    </Timeline.Item>
  );
}

/** Writes the zoom of the View to its Root as `--zoom`, in px per time unit, for CSS that sizes by time. */
function ZoomVar() {
  const view = useView();
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let zoom = Number.NaN;
    const write = (): void => {
      const next = view.state.viewport.get().zoom;
      const root = mark.current?.parentElement;
      if (root && next !== zoom) {
        zoom = next;
        root.style.setProperty('--zoom', String(next));
      }
    };
    write();
    return view.state.viewport.subscribe(write);
  }, [view]);
  return <span ref={mark} hidden />;
}

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

const itemComponents = {
  title: Title,
  // The finale: plain Items, as the title.
  feature: Feature,
  replay: Replay,
  clip: Clip,
  sound: Sound,
  morph: Morph,
  marker: Marker,
  // The keyframes and the curve through them: the bezier editor, to become a Plugin of its own.
  keyframe: BezierKeyframe,
  curve: BezierCurve,
};

/**
 * What the showreel does with the public API only: it loops the Clock and keeps the Playhead in the middle while it
 * plays. The View has no follow mode, so the follow is app code: a pan in each frame, which also writes the Playhead
 * again in the same call. A drag or a pan by the user holds it for a moment, and it glides back.
 */
function Director({ clock, resume }: { clock: DemoClock; resume: boolean }) {
  const view = useView();
  const timeline = useTimeline<ShowTimeline>();
  const width = useValue(view.state.width);

  // The Playhead starts on the title, which a mount after a reset does again. The Timeline before a reset paused the
  // Clock as it went, so it plays on if it played.
  useEffect(() => {
    clock.seek(timeline.timeModel.toSeconds(showStart));
    if (resume) {
      clock.play();
    }
  }, [clock, resume, timeline]);

  // The first zoom, once the width is known: ten seconds on a wide screen, a little less on a phone, with the
  // Playhead in the middle.
  const zoomed = useRef(false);
  useEffect(() => {
    if (width > 0 && !zoomed.current) {
      zoomed.current = true;
      const half = Math.min(10, Math.max(6, width / 110)) * 500;
      const start = Math.max(0, showStart - half);
      view.setVisibleRange(start, start + 2 * half);
    }
  }, [view, width]);

  const follow = useRef({ offset: 0, lastStart: Number.NaN, holdUntil: 0 });
  useEveryFrame(() => {
    const state = follow.current;
    const { start: current, zoom } = view.state.viewport.get();
    const half = view.state.width.get() / zoom / 2;
    const now = performance.now();
    // Someone else moved the View, or the user drags: hold the follow for a moment.
    const preview = timeline.state.preview.get();
    const userDrag = preview && !preview.ids.every(id => edits.some(edit => edit.id === id));
    if ((!Number.isNaN(state.lastStart) && Math.abs(current - state.lastStart) * zoom > 0.5) || userDrag) {
      state.holdUntil = now + 1200;
    }
    // The end: it stops between "...and more!" and "Play again", exactly there.
    const ended = timeline.state.playing.get() && timeline.now() >= showEnd;
    if (ended) {
      clock.pause();
      clock.seek(timeline.timeModel.toSeconds(showEnd));
    }
    if (half > 0 && (timeline.state.playing.get() || ended)) {
      // Not before 0: the pan bounds would keep the end and change the zoom.
      const target = Math.max(0, timeline.now() - half);
      if (now < state.holdUntil) {
        state.offset = current - target;
      } else {
        // The offset from the middle shrinks in every frame, so the View glides back and then stays exactly on it.
        state.offset = Math.abs(state.offset * zoom) < 0.5 ? 0 : state.offset * 0.86;
        view.setVisibleRange(target + state.offset, target + state.offset + 2 * half);
      }
    }
    state.lastStart = view.state.viewport.get().start;
  });

  return null;
}

const ease = (share: number): number => (1 - Math.cos(Math.PI * clamp(share, 0, 1))) / 2;

/** Where an Item of the edits is: its time and its row. */
interface Place {
  start: number;
  duration: number;
  trackId: string;
}

/** What the cursor needs to find its place: the Root, and the boxes of the Root and of a lane. */
interface Spot {
  root: HTMLElement;
  origin: DOMRect;
  lane: DOMRect;
  view: View;
}

/**
 * What the cursor of the edits holds, and whether it presses: `grip` picks its shape, `at` finds the point it holds,
 * in px from the Root, from the times and values of the edit and not from the elements, so it is exactly there.
 */
interface Held {
  grip: 'middle' | 'end' | 'point';
  pressed: boolean;
  at(spot: Spot): { x: number; y: number };
}

const placeOf = (item: ShowItem): Place => ({
  start: item.start,
  duration: item.duration ?? 0,
  trackId: item.trackId ?? tracks[0]?.id ?? '',
});

/** The places of the Items of the edits as the data has them, to put back when the time goes back before an edit. */
const originals = new Map(
  items.filter(item => edits.some(edit => edit.id === item.id)).map(item => [item.id, placeOf(item)]),
);

type KeyframeState = Pick<ShowItem, 'value' | 'handleIn' | 'handleOut'>;

/** The `write` of each Preview that the showreel shows itself. A Preview with another `write` is the user's. */
const automated = new WeakSet<object>();

/** Shows the change of an edit as a Preview of the showreel. */
function showEdit<TState extends object>(timeline: ShowTimeline, id: string, change: TState): void {
  const write = (tx: TransactionWriter<ShowItem>): void => tx.updateItem(id, change);
  automated.add(write);
  timeline.setPreview({ ids: [id], write });
}

/** The keyframes of the keyframe edits as the data has them, to put back as the Items of `originals`. */
const keyframeOriginals = new Map(
  items
    .filter(item => keyframeEdits.some(edit => edit.id === item.id))
    .map((item): [string, KeyframeState] => [
      item.id,
      {
        value: item.value ?? 0,
        ...(item.handleIn ? { handleIn: item.handleIn } : {}),
        ...(item.handleOut ? { handleOut: item.handleOut } : {}),
      },
    ]),
);

/** The place of an edit at `share` of the way: the times ease, the row changes half way, as a drag that crosses. */
function placeAt(from: Place, to: Place, share: number): Place {
  return {
    start: Math.round(from.start + (to.start - from.start) * share),
    duration: Math.round(from.duration + (to.duration - from.duration) * share),
    trackId: share < 0.5 ? from.trackId : to.trackId,
  };
}

/** The middle of a row, in px from the Root. */
function middleOf({ root, origin }: Spot, trackId: string): number {
  const row = root.querySelector(`[data-timelined="track"][data-kind="${trackId}"]`)?.getBoundingClientRect();
  return row ? row.top + row.height / 2 - origin.top : 0;
}

/** The height of a value in a row, in px from the Root, as the bezier editor draws it: 6 px in from each edge. */
function heightOf({ root, origin }: Spot, trackId: string, value: number): number {
  const row = root.querySelector(`[data-timelined="track"][data-kind="${trackId}"]`)?.getBoundingClientRect();
  return row ? row.top + 6 + (1 - value) * (row.height - 12) - origin.top : 0;
}

/**
 * Plays an edit of `edit` at `time`: nothing before it, the cursor on its way to the Item just before, a Preview that
 * eases from `from` to `to` while it runs, a commit at its end, and the Item as it was when the time goes back before
 * it. Gives what the cursor holds.
 */
function playEdit<TState extends object>(
  timeline: ShowTimeline,
  done: Set<string>,
  edit: { id: string; from: number; to: number },
  time: number,
  ours: boolean,
  from: TState,
  to: TState,
  between: (share: number) => TState,
  hold: (share: number, pressed: boolean) => Held,
): Held | null {
  if (ours && time < edit.from && done.has(edit.id)) {
    done.delete(edit.id);
    timeline.transact(tx => tx.updateItem(edit.id, from), { meta: { history: 'ignore' } });
  }
  if (!ours || time < edit.from - 400) {
    return null;
  }
  if (time < edit.from) {
    return hold(0, false);
  }
  if (time < edit.to) {
    const share = ease((time - edit.from) / (edit.to - edit.from));
    const changed = between(share);
    if (timeline.state.selection.get().ids[0] !== edit.id) {
      timeline.commands.select({ ids: [edit.id] });
    }
    showEdit(timeline, edit.id, changed);
    return hold(share, true);
  }
  if (!done.has(edit.id)) {
    done.add(edit.id);
    showEdit(timeline, edit.id, to);
    timeline.commitPreview({ meta: { history: 'ignore' } });
    timeline.commands.clearSelection();
  }
  return time < edit.to + 300 ? hold(1, false) : null;
}

/** An edit of an Item: a move or a trim, held on the end edge for a trim and at one point of the Item for a move. */
function playItemEdit(
  timeline: ShowTimeline,
  done: Set<string>,
  edit: (typeof edits)[number],
  time: number,
  ours: boolean,
) {
  const from = originals.get(edit.id);
  // The user can delete the Item: its edits are skipped then.
  if (!from || !timeline.state.items.get().has(edit.id)) {
    return null;
  }
  const to: Place = { ...from, ...edit.change };
  return playEdit(
    timeline,
    done,
    edit,
    time,
    ours,
    from,
    to,
    share => placeAt(from, to, share),
    (share, pressed) => ({
      grip: edit.grip,
      pressed,
      at: spot => {
        const place = placeAt(from, to, share);
        const at = edit.grip === 'end' ? place.start + place.duration : place.start + from.duration * 0.35;
        return {
          x: spot.lane.left - spot.origin.left + spot.view.timeToPx(at),
          // Between two rows it glides from the middle of one to the middle of the other.
          y: middleOf(spot, from.trackId) + (middleOf(spot, to.trackId) - middleOf(spot, from.trackId)) * share,
        };
      },
    }),
  );
}

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
const mixHandle = (a: Handle | undefined, b: Handle | undefined, share: number): Handle | undefined =>
  a && b ? { dt: mix(a.dt, b.dt, share), dv: mix(a.dv, b.dv, share) } : (b ?? a);

/** The state of a keyframe at `share` of the way from `from` to `to`. */
function keyframeAt(from: KeyframeState, to: KeyframeState, share: number): KeyframeState {
  const handleIn = mixHandle(from.handleIn, to.handleIn, share);
  const handleOut = mixHandle(from.handleOut, to.handleOut, share);
  return {
    value: mix(from.value ?? 0, to.value ?? 0, share),
    ...(handleIn ? { handleIn } : {}),
    ...(handleOut ? { handleOut } : {}),
  };
}

/** An edit of a keyframe: a drag of the diamond, held at it, or of its later handle, held at the end of the handle. */
function playKeyframeEdit(
  timeline: ShowTimeline,
  done: Set<string>,
  edit: (typeof keyframeEdits)[number],
  time: number,
  ours: boolean,
) {
  const from = keyframeOriginals.get(edit.id);
  const item = timeline.state.items.get().get(edit.id);
  if (!from || !item) {
    return null;
  }
  const to: KeyframeState = { ...from, ...edit.change };
  // The time to the next keyframe, which the later handle is a share of.
  const next = [...timeline.state.items.get().values()]
    .filter(other => other.type === 'keyframe' && other.trackId === item.trackId && other.start > item.start)
    .reduce((nearest, other) => Math.min(nearest, other.start), Number.POSITIVE_INFINITY);
  const gap = Number.isFinite(next) ? next - item.start : 0;
  const trackId = item.trackId ?? 'middle';
  return playEdit(
    timeline,
    done,
    edit,
    time,
    ours,
    from,
    to,
    share => keyframeAt(from, to, share),
    (share, pressed) => ({
      grip: 'point',
      pressed,
      at: spot => {
        const state = keyframeAt(from, to, share);
        const handle = edit.grip === 'handle' ? state.handleOut : undefined;
        const at = item.start + (handle ? handle.dt * gap : 0);
        return {
          x: spot.lane.left - spot.origin.left + spot.view.timeToPx(at),
          y: heightOf(spot, trackId, (state.value ?? 0) + (handle?.dv ?? 0)),
        };
      },
    }),
  );
}

/** Puts the cursor where it holds, or hides it while it holds nothing. */
function writeCursor(element: HTMLSpanElement | null, view: View, held: Held | null): void {
  const root = element?.parentElement;
  const lane = root?.querySelector('[data-timelined="track-lane"]')?.getBoundingClientRect();
  if (!element || !root || !lane || !held) {
    element?.toggleAttribute('hidden', true);
    return;
  }
  const { x, y } = held.at({ root, origin: root.getBoundingClientRect(), lane, view });
  element.toggleAttribute('hidden', false);
  element.toggleAttribute('data-pressed', held.pressed);
  element.dataset.grip = held.grip;
  element.style.transform = `translate(${x}px, ${y}px)`;
}

/**
 * The edits that the showreel plays without the user: each one is a Preview that eases from the Item as it was to the
 * change, as a drag would show it, with a cursor that holds it, and a commit at its end. The commits are not history
 * (`history: 'ignore'`), so an undo of the user undoes only what the user did. When the time goes back before an
 * edit, as at a start again, the Item goes back as it was.
 */
function Editor() {
  const timeline = useTimeline<ShowTimeline>();
  const view = useView();
  const cursor = useRef<HTMLSpanElement>(null);
  const done = useRef(new Set<string>());
  useEveryFrame(() => {
    const time = timeline.now();
    const preview = timeline.state.preview.get();
    // A Preview of the user wins, also on an Item of an edit: the edits wait for it.
    const ours = !preview || automated.has(preview.write);
    let held: Held | null = null;
    for (const edit of edits) {
      held = playItemEdit(timeline, done.current, edit, time, ours) ?? held;
    }
    for (const edit of keyframeEdits) {
      held = playKeyframeEdit(timeline, done.current, edit, time, ours) ?? held;
    }
    writeCursor(cursor.current, view, held);
  });

  return (
    <span ref={cursor} className="showreel-cursor" hidden aria-hidden="true">
      {/* An arrow for a move and a point, its tip at the point it holds, and a resize cursor for a trim, its middle on the edge. */}
      <svg className="showreel-cursor-move" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M0 0 11.5 7.5 6 8.1 9.2 13.5 7 14.5 4 8.9 0 12.5z" />
      </svg>
      <svg className="showreel-cursor-end" viewBox="-10 -10 20 20" aria-hidden="true">
        <path d="M-9 0-5-4v2.5H5V-4l4 4-4 4V1.5H-5V4z" />
      </svg>
    </span>
  );
}

/**
 * The frame of the showreel. It wears the look of the look clip under the Playhead, as `data-look`, written to the
 * element, not rendered.
 */
function Frame({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const [frameElement, setFrameElement] = useState<HTMLDivElement | null>(null);
  const own = useCallback((node: HTMLDivElement | null) => {
    frame.current = node;
    setFrameElement(node);
  }, []);
  useEveryFrame(timeline => {
    const element = frame.current;
    if (!element) {
      return;
    }
    const time = timeline.now();
    const preview = timeline.state.preview.get();
    let look: string | undefined;
    for (const item of timeline.state.items.get().values()) {
      const shown = (preview?.items.get(item.id) ?? item) as ShowItem;
      if (shown.look && shown.start <= time && time < shown.start + (shown.duration ?? 0)) {
        look = shown.look;
      }
    }
    if (element.dataset.look !== look) {
      if (look) {
        element.dataset.look = look;
      } else {
        delete element.dataset.look;
      }
    }
  });
  return (
    // Focusable, so the keys reach the Timeline from anywhere in the frame (`keyTarget` of `ShowRoot`).
    <div ref={own} className="showreel" tabIndex={-1}>
      <FrameElement value={frameElement}>{children}</FrameElement>
    </div>
  );
}

/** The element of the frame, for the Root, which takes its keys there. */
const FrameElement = createContext<HTMLDivElement | null>(null);

/**
 * The Root of the showreel. Its keys count anywhere in the frame, the toolbar and the list of keys too, not only with
 * the focus on an Item, so Space plays once the user is in the showreel and does not scroll the page. A key in a
 * control, as a button, is left to it.
 */
function ShowRoot({ children }: { children: ReactNode }) {
  const frame = use(FrameElement);
  return (
    <Timeline.Root
      className="showreel-timeline"
      itemComponents={itemComponents}
      panBounds={{ start: 0, end: showEnd + followRoom }}
      aria-label="Showreel"
      keyTarget={frame}
    >
      {children}
    </Timeline.Root>
  );
}

/** How fast the Clock runs, as `0.4x`, written to the element in every frame. */
function Speed({ clock }: { clock: DemoClock }) {
  const speed = useRef<HTMLSpanElement>(null);
  useEveryFrame(() => {
    const rate = clock.rate();
    if (speed.current) {
      speed.current.textContent = `${rate.toFixed(rate < 1 ? 2 : 1)}x`;
      speed.current.toggleAttribute('data-changed', Math.abs(rate - 1) > 0.01);
    }
  });
  return (
    <span ref={speed} className="showreel-speed">
      1.0x
    </span>
  );
}

/** The name of the look the showreel wears, from the frame: hidden without one. */
function Look() {
  const name = useRef<HTMLSpanElement>(null);
  useEveryFrame(() => {
    const look = name.current?.closest<HTMLElement>('.showreel')?.dataset.look ?? '';
    if (name.current && name.current.textContent !== look) {
      name.current.textContent = look;
      name.current.toggleAttribute('hidden', look === '');
    }
  });
  return <span ref={name} className="showreel-look" hidden />;
}

/** The keys of the showreel, from the Plugins of `editorPreset` and of history. `Mod` is the Command key or Ctrl. */
const shortcuts: [keys: string[], what: string][] = [
  [['Space'], 'Play or pause'],
  [['Arrows'], 'Move between items'],
  [['Shift', 'Arrows'], 'Select more items'],
  [['Alt', 'Arrows'], 'Move the selected items'],
  [['Alt', 'Enter'], 'Grab, move with arrows, Enter to drop'],
  [['S'], 'Split at the playhead'],
  [['Delete'], 'Delete'],
  [['Mod', 'A'], 'Select all'],
  [['Mod', 'Z'], 'Undo'],
  [['Shift', 'Mod', 'Z'], 'Redo'],
  [['Esc'], 'Cancel a drag or a grab'],
];

/** The name of a key to show: `Mod` is the Command key on Apple devices, and Ctrl elsewhere. */
const nameOf = (key: string, mod: string): string => (key === 'Mod' ? mod : key);

/** A subscription that never calls back: the platform does not change while the page is open. */
const noChange = (): (() => void) => () => undefined;

/** `Mod` as the platform calls it: the Command key on Apple devices, Ctrl elsewhere and on the server. */
function useModKey(): string {
  return useSyncExternalStore(
    noChange,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? '\u2318' : 'Ctrl'),
    () => 'Ctrl',
  );
}

/**
 * A button that shows the keys of the showreel, in a popover: the top layer of the browser, so the frame, which clips
 * its content, does not cut it off. The browser closes it on Escape and on a press outside. It opens under the button,
 * takes the focus, and gives it to the frame when it closes, so the keys work at once; it closes when the page
 * scrolls, as it does not follow.
 */
function Shortcuts() {
  const id = useId();
  const mod = useModKey();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = panel.current;
    if (!element) {
      return;
    }
    const close = (): void => element.hidePopover();
    const toggle = (event: Event): void => {
      const opened = (event as ToggleEvent).newState === 'open';
      setOpen(opened);
      if (opened) {
        window.addEventListener('scroll', close, { passive: true, once: true });
        element.focus();
      } else {
        window.removeEventListener('scroll', close);
        // The browser gives the focus back to the button, where Space would open the list again: the frame takes it.
        const focused = document.activeElement;
        if (!focused || focused === document.body || focused === button.current || element.contains(focused)) {
          element.closest<HTMLElement>('.showreel')?.focus({ preventScroll: true });
        }
      }
    };
    element.addEventListener('toggle', toggle);
    return () => {
      element.removeEventListener('toggle', toggle);
      window.removeEventListener('scroll', close);
    };
  }, []);
  /** Puts the popover under the button, its right edge on the right edge of the button, and opens or closes it. */
  const toggle = (): void => {
    const at = button.current?.getBoundingClientRect();
    const element = panel.current;
    if (!at || !element) {
      return;
    }
    element.style.top = `${at.bottom + 8}px`;
    element.style.right = `${window.innerWidth - at.right}px`;
    element.togglePopover();
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className="showreel-help"
        aria-label="Keyboard shortcuts"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        ?
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label="Keyboard shortcuts"
        tabIndex={-1}
        className="showreel-keys"
      >
        <p>Click the timeline or Tab into it, then:</p>
        <dl>
          {shortcuts.map(([keys, what]) => (
            <div key={what}>
              <dt>
                {keys.map(key => (
                  <kbd key={key}>{nameOf(key, mod)}</kbd>
                ))}
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}

/** Play and pause, with the icon of what a click does. */
function PlayButton() {
  const timeline = useTimeline();
  const playing = useValue(timeline.state.playing);
  return (
    <button
      type="button"
      className="showreel-play"
      aria-label={playing ? 'Pause' : 'Play'}
      onClick={() => {
        if (playing) {
          timeline.clock.pause();
        } else if (timeline.now() >= showEnd) {
          playAgain(timeline);
        } else {
          timeline.clock.play();
        }
      }}
    >
      <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
        {playing ? (
          <path d="M4 2.5h2.5v11H4zM9.5 2.5H12v11H9.5z" fill="currentColor" />
        ) : (
          <path d="M4.5 2.2 13 8l-8.5 5.8z" fill="currentColor" />
        )}
      </svg>
    </button>
  );
}

/**
 * The showreel of the landing page: a live Timeline that plays through what the library does, a chapter for each
 * thing, with the Playhead in the middle. It is the real thing: every Item can be selected, dragged, trimmed and undone
 * while it plays. Reset starts over with a new Timeline, as the Items are not controlled.
 */
export function Showreel() {
  const [clock] = useState(() => createDemoClock(rates));
  // Each reset is a new run, which plays on if the showreel played.
  const [run, setRun] = useState({ count: 0, resume: false });
  useAutoplay(clock);
  return (
    <Timeline.Provider
      key={run.count}
      defaultItems={items}
      defaultTracks={tracks}
      plugins={plugins}
      clock={clock}
      itemTypes={itemTypes}
    >
      <Frame>
        <div className="showreel-bar">
          <PlayButton />
          <Timeline.Time className="showreel-time" />
          <Speed clock={clock} />
          <Look />
          <button
            type="button"
            className="showreel-reset"
            onClick={() => setRun(({ count }) => ({ count: count + 1, resume: clock.playing }))}
          >
            Reset
          </button>
          <Shortcuts />
        </div>
        <BezierEditor minGap={120}>
          <ShowRoot>
            <Director clock={clock} resume={run.resume} />
            <Editor />
            <ZoomVar />
            <Timeline.Ruler />
            <Timeline.Tracks>
              {({ track }) => (
                <Timeline.Track data-kind={track?.id}>
                  <Timeline.TrackLane />
                </Timeline.Track>
              )}
            </Timeline.Tracks>
            <Timeline.Playhead />
          </ShowRoot>
        </BezierEditor>
      </Frame>
    </Timeline.Provider>
  );
}
