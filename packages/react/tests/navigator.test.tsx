import { createTimeline, createView, Timeline } from '@timelined/react';
import { describe, expect, it } from 'vitest';
import { render } from './fixtures/render';

/** A Root 400 px wide at 0.1 px per ms over `a` from 0 to 1000 and `b` from 2000 to 8000, with a Navigator. */
async function renderNavigator() {
  const timeline = createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 1000 },
      { id: 'b', start: 2000, duration: 6000 },
    ],
  });
  const view = createView(timeline, { defaultViewport: { zoom: 0.1 } });
  const container = await render(
    <Timeline.Root view={view} style={{ width: 400 }}>
      <Timeline.Tracks>
        {() => (
          <Timeline.Track>
            <Timeline.TrackLane />
          </Timeline.Track>
        )}
      </Timeline.Tracks>
      <Timeline.Navigator className="bar" />
    </Timeline.Root>,
  );
  const navigator = container.querySelector<HTMLElement>('[data-timelined="navigator"]');
  return { view, container, navigator };
}

describe('Timeline.Navigator', () => {
  it('renders a scrollbar of the root that takes the focus, with its thumb, and the props on the track', async () => {
    const { container, navigator } = await renderNavigator();
    const root = container.querySelector('[data-timelined="root"]');

    expect([
      navigator?.getAttribute('role'),
      navigator?.tabIndex,
      navigator?.getAttribute('aria-controls') === root?.id && root?.id !== '',
      navigator?.className,
      navigator?.firstElementChild?.getAttribute('data-timelined'),
    ]).toEqual(['scrollbar', 0, true, 'bar', 'navigator-thumb']);
  });

  it('sizes its thumb to the part of the extent that the View shows', async () => {
    const { view, navigator } = await renderNavigator();
    view.setVisibleRange(0, 2000);

    // The extent is 0 to 8000 of the Items.
    expect((navigator?.firstElementChild as HTMLElement | null)?.style.width).toBe('25%');
  });
});
