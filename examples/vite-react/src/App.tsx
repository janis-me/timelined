import { type AnyItem, type AnyTrack, Timeline, useSelection } from '@timelined/react';
import type { ReactNode } from 'react';

const tracks: AnyTrack[] = [{ id: 'video' }, { id: 'audio' }, { id: 'music', parentId: 'audio' }];

const trackNames: Record<string, string> = { video: 'Video', audio: 'Audio', music: 'Music' };

const items: AnyItem[] = [
  { id: 'intro', trackId: 'video', start: 0, duration: 1500, label: 'Intro' },
  { id: 'scene', trackId: 'video', start: 1500, duration: 2500, label: 'Scene' },
  { id: 'title', trackId: 'video', start: 4500, label: 'Title', type: 'marker' },
  { id: 'voice', trackId: 'audio', start: 500, duration: 3000, label: 'Voice' },
  { id: 'theme', trackId: 'music', start: 0, duration: 5000, label: 'Theme' },
];

function Marker({ item }: { item: AnyItem }): ReactNode {
  return <Timeline.Item className="marker">{item.label}</Timeline.Item>;
}

const itemComponents = { marker: Marker };

/** Lives outside the Root and still reads the Timeline, through the Provider. */
function SelectionStatus(): ReactNode {
  const { ids } = useSelection();
  return <p>Selection: {ids.length > 0 ? ids.join(', ') : 'nothing'}</p>;
}

export function App(): ReactNode {
  return (
    <main>
      <h1>timelined</h1>
      <p>Click an Item to select it. Click the empty part of a lane to clear the Selection.</p>
      <Timeline.Provider defaultItems={items} defaultTracks={tracks}>
        <SelectionStatus />
        <Timeline.Root className="timeline" itemComponents={itemComponents}>
          <Timeline.Tracks>
            {({ track, level }) => (
              <Timeline.Track>
                <Timeline.TrackHeader style={{ paddingInlineStart: visibleTrack.level * 12 }}>
                  {track ? trackNames[track.id] : null}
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
