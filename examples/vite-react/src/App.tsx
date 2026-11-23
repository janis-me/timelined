import { type AnyItem, Timeline, useSelection } from '@timelined/react';
import type { ReactNode } from 'react';

const items: AnyItem[] = [
  { id: 'intro', start: 0, duration: 4000, label: 'Intro' },
  { id: 'verse', start: 4000, duration: 8000, label: 'Verse' },
  { id: 'chorus', start: 12000, duration: 6000, label: 'Chorus' },
  { id: 'marker', start: 18000 },
];

/** Lives outside the Root and still reads the Timeline, through the Provider. */
function SelectionStatus(): ReactNode {
  const { ids } = useSelection();
  return <p className="status">Selection: {ids.length > 0 ? ids.join(', ') : 'nothing'}</p>;
}

export function App(): ReactNode {
  return (
    <main>
      <h1>timelined</h1>
      <p>Click an Item to select it. Click the empty area to clear the Selection.</p>
      <Timeline.Provider defaultItems={items}>
        <SelectionStatus />
        <Timeline.Root className="timeline">
          <Timeline.TrackLane className="lane" />
        </Timeline.Root>
      </Timeline.Provider>
    </main>
  );
}
