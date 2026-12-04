import { type Item, type ItemTypeDef, Timeline, type Track, useCreateTimeline, useTimeline } from '@timelined/react';
import { type Constraint, durationConstraint } from '@timelined/react/plugins';
import { editorPreset } from '@timelined/react/presets';
import { type ReactNode, useMemo, useState } from 'react';
import { TryThis } from '../TryThis';

// Made once, outside of a render: new Plugin objects would set up again and start over.
const plugins = editorPreset();

const tracks: Track[] = [{ id: 'video' }, { id: 'voice' }, { id: 'music' }];

const trackNames: Record<string, string> = { video: 'Video', voice: 'Voice', music: 'Music' };

/** What a Track holds. A clip of one kind belongs on a Track of the same kind. */
const trackKinds: Record<string, 'video' | 'audio'> = { video: 'video', voice: 'audio', music: 'audio' };

const kindOf = (item: Item): 'video' | 'audio' => (item.type === 'audio' ? 'audio' : 'video');

// Milliseconds.
const items: Item[] = [
  { id: 'shot-1', trackId: 'video', start: 500, duration: 3000, label: 'Shot 1' },
  { id: 'shot-2', trackId: 'video', start: 3500, duration: 2500, label: 'Shot 2' },
  { id: 'title', trackId: 'video', start: 6500, duration: 1500, label: 'Title', type: 'title' },
  { id: 'line-1', trackId: 'voice', start: 1000, duration: 2000, label: 'Line 1', type: 'audio' },
  { id: 'line-2', trackId: 'voice', start: 4000, duration: 1800, label: 'Line 2', type: 'audio' },
  { id: 'score', trackId: 'music', start: 0, duration: 8000, label: 'Score', type: 'audio' },
];

const classNames: Record<string, string> = { audio: 'audio', title: 'title' };

function Clip({ item }: { item: Item }): ReactNode {
  return (
    <Timeline.Item className={classNames[item.type ?? '']}>
      <Timeline.ResizeHandle edge="start" />
      {item.label}
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

// The lane looks up the type of an Item and falls back to the DefaultItem of the library, not to `default`.
const itemComponents = { default: Clip, audio: Clip, title: Clip };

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
  const timeline = useCreateTimeline({
    defaultItems: items,
    defaultTracks: tracks,
    // The Timeline option, as the rules change at runtime: the Constraints of the editing Plugin go to the function.
    lists: { constraints },
    itemTypes,
    plugins,
  });

  return (
    <main>
      <h1>Rules</h1>
      <p>Each switch turns one rule on or off.</p>
      <TryThis
        steps={[
          'Drag a voice line onto the video Track.',
          'Shrink a clip from its end.',
          'Lock the music Track, then try to edit the score.',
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
