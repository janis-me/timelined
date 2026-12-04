import { Timeline, type View } from '@timelined/react';
import type { PlaybackCommands } from '@timelined/react/plugins';
import { editorPreset } from '@timelined/react/presets';
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { ExposeView } from './fixtures/components';
import { click, itemElements, render } from './fixtures/render';

describe('the S key on an Item', () => {
  it('splits it at the Playhead into two Item elements, and the browser focus stays on the left part', async () => {
    let view: View | undefined;
    const container = await render(
      <Timeline.Provider defaultItems={[{ id: 'a', start: 0, duration: 1000 }]} plugins={editorPreset()}>
        <Timeline.Root style={{ width: 1000 }} defaultViewport={{ zoom: 0.5 }}>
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
    act(() => view?.timeline.run<PlaybackCommands>({ command: 'seek', args: { time: 400 } }));
    const left = itemElements(container)[0] as HTMLElement;
    await click(left, { x: 10, y: 5 });

    await act(() => userEvent.keyboard('s'));

    expect([itemElements(container).map(element => element.style.width), document.activeElement === left]).toEqual([
      ['200px', '300px'],
      true,
    ]);
  });
});
