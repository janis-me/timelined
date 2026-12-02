import { Timeline } from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import axe from 'axe-core';
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Clips, Editor } from './fixtures/components';
import { click, itemElements, render } from './fixtures/render';

const tracks = [{ id: 'video' }, { id: 'audio' }];
const items = [
  { id: 'a', trackId: 'video', start: 0, duration: 1000, label: 'Interview' },
  { id: 'b', trackId: 'audio', start: 2000, duration: 1000, label: 'Music' },
];

/** The rules of axe that fail, by id, for the rendered Timeline. */
async function violations(container: HTMLElement): Promise<string[]> {
  const results = await axe.run(container);
  return results.violations.map(violation => violation.id);
}

describe('a Timeline checked by axe', () => {
  it('has no violation as it renders', async () => {
    const container = await render(<Editor items={items} tracks={tracks} />);

    expect(await violations(container)).toEqual([]);
  });

  it('has no violation with an Item that has the Focus and is selected', async () => {
    const container = await render(<Editor items={items} tracks={tracks} />);

    await click(itemElements(container)[0] as HTMLElement);

    expect(await violations(container)).toEqual([]);
  });

  it('has no violation while an Item is grabbed with keys', async () => {
    const container = await render(<Editor items={items} tracks={tracks} />);
    await click(itemElements(container)[0] as HTMLElement);

    await act(() => userEvent.keyboard('{Alt>}{Enter}{/Alt}{ArrowRight}'));

    expect(await violations(container)).toEqual([]);
  });

  it('has no violation with resize handles and a snap guide', async () => {
    const container = await render(
      <Clips items={[{ id: 'a', start: 0, duration: 1000, label: 'Interview' }]} snapGuide />,
    );

    expect(await violations(container)).toEqual([]);
  });

  it('has no violation with a Track without a header and without an Item on screen', async () => {
    const plugins = editorPreset();
    const container = await render(
      <Timeline.Provider defaultItems={items.slice(0, 1)} defaultTracks={tracks} plugins={plugins}>
        <Timeline.Root>
          <Timeline.Tracks>
            {() => (
              <Timeline.Track>
                <Timeline.TrackLane />
              </Timeline.Track>
            )}
          </Timeline.Tracks>
        </Timeline.Root>
      </Timeline.Provider>,
    );

    expect(await violations(container)).toEqual([]);
  });

  it('has no violation with a Navigator', async () => {
    const plugins = editorPreset();
    const container = await render(
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
        <Timeline.Root>
          <Timeline.Tracks>
            {() => (
              <Timeline.Track>
                <Timeline.TrackLane />
              </Timeline.Track>
            )}
          </Timeline.Tracks>
          <Timeline.Navigator />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    expect(await violations(container)).toEqual([]);
  });

  it('has no violation with nested Tracks, and a row says whether the Tracks below it are shown', async () => {
    const nested = [
      { id: 'video' },
      { id: 'v1', parentId: 'video' },
      { id: 'audio', collapsed: true },
      { id: 'a1', parentId: 'audio' },
    ];
    const container = await render(<Editor items={items.slice(0, 1)} tracks={nested} />);
    const rows = [...container.querySelectorAll('[role="row"]')].map(row => row.getAttribute('aria-expanded'));

    expect([rows, await violations(container)]).toEqual([['true', null, 'false'], []]);
  });
});
