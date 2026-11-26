import { Timeline, type View } from '@timelined/react';
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { CountedClip, ExposeView, ItemProbe } from './fixtures/components';
import { clipRenders } from './fixtures/counts';
import { render } from './fixtures/render';

describe('an Item component', () => {
  it('renders again only when its own Item changes, not on a change of another Item', async () => {
    let view: View | undefined;
    await render(
      <Timeline.Provider
        defaultItems={[
          { id: 'a', start: 0, duration: 100 },
          { id: 'b', start: 200, duration: 100 },
        ]}
      >
        <Timeline.Root style={{ width: 1000 }} defaultViewport={{ zoom: 1 }} itemComponents={{ default: CountedClip }}>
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
    clipRenders.length = 0;

    act(() => view?.timeline.transact(tx => tx.updateItem('b', { label: 'B' })));

    expect(clipRenders).toEqual(['b']);
  });
});

describe('useItem', () => {
  it('gives the Item with an id, and undefined for one that does not exist', async () => {
    let seen: unknown[] = [];
    await render(
      <Timeline.Provider defaultItems={[{ id: 'a', start: 0 }]}>
        <ItemProbe ids={['a', 'missing']} onItems={items => (seen = items)} />
      </Timeline.Provider>,
    );

    expect(seen).toEqual([{ id: 'a', start: 0 }, undefined]);
  });
});
