import {
  type AnyItem,
  type AnyTrack,
  type Constraint,
  durationConstraint,
  type ItemTypeDef,
  Timeline,
  useCreateTimeline,
  useTimeline,
} from '@timelined/react';
import { type ReactNode, useMemo, useState } from 'react';
import { TryThis } from '../TryThis';

const tracks: AnyTrack[] = [{ id: 'video' }, { id: 'voice' }, { id: 'music' }];

const trackNames: Record<string, string> = { video: 'Video', voice: 'Voice', music: 'Music' };

/** What a Track holds. A clip of one kind belongs on a Track of the same kind. */
const trackKinds: Record<string, 'video' | 'audio'> = { video: 'video', voice: 'audio', music: 'audio' };

const kindOf = (item: AnyItem): 'video' | 'audio' => (item.type === 'audio' ? 'audio' : 'video');

// Milliseconds.
const items: AnyItem[] = [
  { id: 'shot-1', trackId: 'video', start: 500, duration: 3000, label: 'Shot 1' },
  { id: 'shot-2', trackId: 'video', start: 3500, duration: 2500, label: 'Shot 2' },
  { id: 'title', trackId: 'video', start: 6500, duration: 1500, label: 'Title', type: 'title' },
  { id: 'line-1', trackId: 'voice', start: 1000, duration: 2000, label: 'Line 1', type: 'audio' },
  { id: 'line-2', trackId: 'voice', start: 4000, duration: 1800, label: 'Line 2', type: 'audio' },
  { id: 'score', trackId: 'music', start: 0, duration: 8000, label: 'Score', type: 'audio' },
];

const classNames: Record<string, string> = { audio: 'audio', title: 'title' };

function Clip({ item }: { item: AnyItem }): ReactNode {
  return (
    <Timeline.Item className={classNames[item.type ?? '']}>
      <Timeline.ResizeHandle edge="start" />
      {item.label}
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

const itemComponents = { default: Clip };

/** A move to another Track is stopped when a clip would land on a Track of the other kind. */
const kindLanes: Constraint = {
  key: 'kind-lanes',
  apply: (proposal, { timeline }) => {
    if (proposal.kind !== 'move' || proposal.trackDelta === 0) {
      return proposal;
    }
    const rows = timeline.state.visibleTracks.get();
    const fits = proposal.items.every(item => {
      const target = rows[rows.findIndex(row => row.trackId === item.trackId) + proposal.trackDelta]?.trackId;
      return target !== undefined && trackKinds[target] === kindOf(item);
    });
    return fits ? proposal : { ...proposal, trackDelta: 0 };
  },
};

/** Nothing starts before 0: a move or a resize of the start stops there. */
const notBeforeZero: Constraint = {
  key: 'not-before-zero',
  apply: proposal =>
    proposal.kind === 'split' || (proposal.kind === 'resize' && proposal.edge === 'end')
      ? proposal
      : {
          ...proposal,
          delta: Math.max(
            proposal.delta,
            -proposal.items.reduce((first, item) => Math.min(first, item.start), Infinity),
          ),
        },
};

const lockedOptions = { movable: false, resizable: 'none', removable: false, splittable: false } as const;

interface RuleSet {
  lanes: boolean;
  minimum: boolean;
  notBeforeZero: boolean;
}

/**
 * Titles have a fixed length: their type says so. No switch for it, because a change of Item options shows in the
 * handles only at the next render, until options are reactive.
 */
const itemTypes: Record<string, ItemTypeDef> = { title: { options: { resizable: 'none' } } };

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}): ReactNode {
  return (
    <label>
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

/** Locks the music Track: its Items keep their place, length and existence. A Track option, so it covers every Item on it. */
function LockMusic(): ReactNode {
  const timeline = useTimeline();
  const [locked, setLocked] = useState(false);
  return (
    <Toggle
      label="Lock the music Track"
      checked={locked}
      onChange={checked => {
        setLocked(checked);
        timeline.transact(tx => tx.putTrack({ id: 'music', ...(checked && { itemOptions: lockedOptions }) }));
      }}
    />
  );
}

/** Each rule can be turned on and off, to see what it stops. */
export function Rules(): ReactNode {
  const [rules, setRules] = useState<RuleSet>({ lanes: true, minimum: true, notBeforeZero: true });
  const set = (rule: keyof RuleSet) => (checked: boolean) => setRules(current => ({ ...current, [rule]: checked }));

  const constraints = useMemo(
    () => (defaults: readonly Constraint[]) => [
      ...defaults.filter(constraint => !(rules.minimum && constraint.key === 'duration')),
      ...(rules.minimum ? [durationConstraint({ min: 1000 })] : []),
      ...(rules.lanes ? [kindLanes] : []),
      ...(rules.notBeforeZero ? [notBeforeZero] : []),
    ],
    [rules],
  );
  const timeline = useCreateTimeline({ defaultItems: items, defaultTracks: tracks, constraints, itemTypes });

  return (
    <main>
      <h1>Rules</h1>
      <p>
        What an edit may do comes from Item options (on the Timeline, a Track, a type of Item or one Item) and from
        Constraints, which narrow or stop each move, resize and split. Times are milliseconds.
      </p>
      <TryThis
        steps={[
          'Drag a voice line onto the video Track: it moves in time but stays on its Track. Turn off the lane rule and try again.',
          'Shrink a clip from its end: it stops at one second. Turn off the minimum and it goes down to one millisecond.',
          'Drag the first shot to the left: it stops at 0.',
          'The title has no handles: its type says it cannot be resized.',
          'Lock the music Track, then try to move, trim, split (S) or delete (Delete) the score.',
        ]}
      />
      <Timeline.Provider timeline={timeline}>
        <div className="toolbar">
          <Toggle label="Clips stay on Tracks of their kind" checked={rules.lanes} onChange={set('lanes')} />
          <Toggle label="At least one second long" checked={rules.minimum} onChange={set('minimum')} />
          <Toggle label="Nothing before 0" checked={rules.notBeforeZero} onChange={set('notBeforeZero')} />
          <LockMusic />
        </div>
        <Timeline.Root className="timeline" defaultViewport={{ zoom: 0.1 }} itemComponents={itemComponents}>
          <Timeline.Ruler />
          <Timeline.Tracks>
            {({ track }) => (
              <Timeline.Track>
                <Timeline.TrackHeader>
                  {track ? `${trackNames[track.id]}${track.itemOptions ? ' (locked)' : ''}` : null}
                </Timeline.TrackHeader>
                <Timeline.TrackLane />
              </Timeline.Track>
            )}
          </Timeline.Tracks>
        </Timeline.Root>
      </Timeline.Provider>
    </main>
  );
}
