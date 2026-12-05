import { Timeline, type View } from '@timelined/react';
import { overwritePlugin } from '@timelined/react/plugins';
import { editorPreset } from '@timelined/react/presets';
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { ExposeView } from './fixtures/components';
import { showChange } from './fixtures/preview';
import { itemElements, render } from './fixtures/render';

describe('a lane during a Preview', () => {
  it('renders the part that a beforeCommit hook adds in the Preview, and the Items it removes go', async () => {
    let view: View | undefined;
    const container = await render(
      <Timeline.Provider
        defaultItems={[
          { id: 'cutter', start: 0, duration: 100 },
          { id: 'long', start: 200, duration: 600 },
          { id: 'short', start: 900, duration: 50 },
        ]}
        defaultSelection={{ kind: 'item', ids: ['cutter'] }}
        plugins={[...editorPreset(), overwritePlugin()]}
      >
        <Timeline.Root style={{ width: 1000 }} defaultViewport={{ zoom: 1 }}>
          <Timeline.Tracks>
            {() => (
              <Timeline.Track>
                <Timeline.TrackLane style={{ height: 40 }} />
              </Timeline.Track>
            )}
          </Timeline.Tracks>
          <ExposeView onView={found => (view = found)} />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    act(() => view && showChange(view.timeline, { kind: 'move', delta: 400, trackDelta: 0 }));
    const during = itemElements(container).map(element => element.style.transform);
    act(() => view && showChange(view.timeline, { kind: 'move', delta: 850, trackDelta: 0 }));
    const over = itemElements(container).map(element => element.style.transform);

    expect([during, over]).toEqual([
      ['translateX(200px)', 'translateX(400px)', 'translateX(500px)', 'translateX(900px)'],
      ['translateX(200px)', 'translateX(850px)'],
    ]);
  });
});
