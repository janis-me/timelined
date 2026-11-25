import { type AnyItem, type AnyTrack, Timeline, useCreateTimeline, useItems } from '@timelined/react';
import { type ReactNode, useState } from 'react';
import { TryThis } from '../TryThis';

/** A person of the team, one per Track. */
const people: Record<string, { name: string; role: string }> = {
  ana: { name: 'Ana Silva', role: 'Host' },
  ben: { name: 'Ben Okafor', role: 'Editor' },
  chloe: { name: 'Chloe Martin', role: 'Sound' },
};

const tracks: AnyTrack[] = Object.keys(people).map(id => ({ id }));

/** A task of the production, with how much of it is done, from 0 to 1. */
interface Task extends AnyItem {
  progress: number;
}

// Milliseconds, as a stand-in for the days of a real schedule.
const tasks: Task[] = [
  { id: 'research', trackId: 'ana', start: 0, duration: 3000, label: 'Research', progress: 1 },
  { id: 'record', trackId: 'ana', start: 3500, duration: 2500, label: 'Record', progress: 0.6 },
  { id: 'rough-cut', trackId: 'ben', start: 4000, duration: 4000, label: 'Rough cut', progress: 0.3 },
  { id: 'final-cut', trackId: 'ben', start: 8500, duration: 2500, label: 'Final cut', progress: 0 },
  { id: 'cleanup', trackId: 'chloe', start: 6500, duration: 3000, label: 'Clean up', progress: 0.1 },
  { id: 'mix', trackId: 'chloe', start: 10_000, duration: 2000, label: 'Mix', progress: 0 },
];

function isTask(item: AnyItem): item is Task {
  return 'progress' in item;
}

const initialsOf = (name: string): string =>
  name
    .split(' ')
    .map(part => part[0])
    .join('');

/** A task as a card: its name and a bar of how much of it is done. */
function TaskItem({ item }: { item: AnyItem }): ReactNode {
  const progress = isTask(item) ? item.progress : 0;
  return (
    <Timeline.Item className="task">
      <Timeline.ResizeHandle edge="start" />
      <span className="task-label">{item.label}</span>
      <span className="task-progress" aria-hidden="true">
        <span style={{ width: `${progress * 100}%` }} />
      </span>
      <Timeline.ResizeHandle edge="end" />
    </Timeline.Item>
  );
}

const itemComponents = { default: TaskItem };

/** A person: initials in a circle, the name, the role and how many tasks they have. */
function PersonHeader({ trackId }: { trackId: string }): ReactNode {
  const person = people[trackId];
  const count = [...useItems().values()].filter(item => item.trackId === trackId).length;
  if (!person) {
    return null;
  }
  return (
    <>
      <span className="avatar" aria-hidden="true">
        {initialsOf(person.name)}
      </span>
      <span className="person">
        <span className="person-name">{person.name}</span>
        <span className="person-role">
          {person.role}, {count} {count === 1 ? 'task' : 'tasks'}
        </span>
      </span>
    </>
  );
}

const themes = [
  { id: 'cards', name: 'Cards' },
  { id: 'studio', name: 'Studio' },
] as const;

/** The same Timeline in two looks: everything that differs is in the components above and in app.css. */
export function Styling(): ReactNode {
  const [theme, setTheme] = useState<(typeof themes)[number]['id']>('cards');
  const timeline = useCreateTimeline<Task>({ defaultItems: tasks, defaultTracks: tracks });
  return (
    <main>
      <h1>Styling</h1>
      <p>
        The library renders bare elements with data attributes and writes only their place and size. The look comes from
        the components and the CSS of the app: here, avatars in the headers, cards with a progress bar, and the labels
        of the Ruler.
      </p>
      <TryThis
        steps={[
          'Switch between the two looks: the data, the Selection and the zoom stay.',
          'Select, drag and trim a task: the state attributes (data-selected, data-dragging) drive the styles.',
          'Move a task to another person: the count in both headers follows.',
        ]}
      />
      <fieldset className="toolbar">
        <legend>Look</legend>
        {themes.map(({ id, name }) => (
          <label key={id}>
            <input type="radio" name="theme" checked={theme === id} onChange={() => setTheme(id)} />
            {name}
          </label>
        ))}
      </fieldset>
      <Timeline.Provider timeline={timeline}>
        <Timeline.Root
          className={`timeline theme-${theme}`}
          defaultViewport={{ zoom: 0.07 }}
          itemComponents={itemComponents}
        >
          <Timeline.Ruler>
            {tick => (
              <Timeline.Tick>
                {tick.level === 'major' && tick.time % 1000 === 0 ? `Day ${tick.time / 1000 + 1}` : null}
              </Timeline.Tick>
            )}
          </Timeline.Ruler>
          <Timeline.Tracks>
            {({ track }) => (
              <Timeline.Track>
                <Timeline.TrackHeader>{track ? <PersonHeader trackId={track.id} /> : null}</Timeline.TrackHeader>
                <Timeline.TrackLane />
              </Timeline.Track>
            )}
          </Timeline.Tracks>
        </Timeline.Root>
      </Timeline.Provider>
    </main>
  );
}
