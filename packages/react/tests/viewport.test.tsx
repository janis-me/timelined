import { Timeline } from '@timelined/react';
import { describe, expect, it } from 'vitest';
import {
  ControlledViewportRoot,
  OwnViewWithLaterLimit,
  RootWithLaterLimit,
  RootWithOwnView,
  RootWithSwappedTimeline,
  RootWithSwappedView,
  TickCountOutsideRoot,
  ZoomControl,
} from './fixtures/components';
import { click, itemElements, render } from './fixtures/render';

function button(container: HTMLElement, label: string): HTMLElement {
  return [...container.querySelectorAll('button')].find(element => element.textContent === label) as HTMLElement;
}

describe('useViewport', () => {
  it('gives the Viewport of the Root around it', async () => {
    const container = await render(
      <Timeline.Root defaultViewport={{ zoom: 0.5 }}>
        <ZoomControl />
      </Timeline.Root>,
    );

    expect(container.querySelector('output')?.textContent).toBe('0.5');
  });

  it('renders again when the Viewport changes', async () => {
    const container = await render(
      <Timeline.Root defaultViewport={{ zoom: 0.5 }}>
        <ZoomControl />
      </Timeline.Root>,
    );

    await click(container.querySelector('button') as HTMLElement);

    expect(container.querySelector('output')?.textContent).toBe('1');
  });
});

describe('useViewport with a View as its argument', () => {
  it('gives the Viewport of that View to a component outside the Root, and follows it', async () => {
    const container = await render(<RootWithOwnView items={[]} />);

    await click(container.querySelector('button') as HTMLElement);

    expect(container.querySelector('output')?.textContent).toBe('0.1');
  });
});

describe('useTicks with a View as its argument', () => {
  it('gives the ticks of that View to a component outside the Root', async () => {
    const container = await render(<TickCountOutsideRoot />);

    expect(container.querySelector('output')?.textContent).toBe('41');
  });
});

describe('useView', () => {
  it('throws outside a Root', async () => {
    await expect(render(<ZoomControl />)).rejects.toThrow('useView must be called inside a <Timeline.Root>.');
  });
});

describe('the zoom limits of Timeline.Root', () => {
  it('stop the zoom of its View', async () => {
    const container = await render(
      <Timeline.Root defaultViewport={{ zoom: 0.5 }} maxZoom={0.75}>
        <ZoomControl />
      </Timeline.Root>,
    );

    await click(container.querySelector('button') as HTMLElement);

    expect(container.querySelector('output')?.textContent).toBe('0.75');
  });
});

describe('Timeline.Root with a View in its view prop', () => {
  it('renders the Items of the Timeline of that View, at its zoom', async () => {
    const container = await render(<RootWithOwnView items={[{ id: 'a', start: 2000, duration: 1000 }]} />);

    expect(itemElements(container)[0]?.style.transform).toBe('translateX(100px)');
  });

  it('follows a change that a component outside the Root makes to the View', async () => {
    const container = await render(<RootWithOwnView items={[{ id: 'a', start: 2000, duration: 1000 }]} />);

    await click(button(container, 'Zoom in'));

    expect(itemElements(container)[0]?.style.transform).toBe('translateX(200px)');
  });
});

describe('a controlled Viewport on Timeline.Root', () => {
  it('changes when the owner passes the reported Viewport back', async () => {
    const container = await render(<ControlledViewportRoot accept />);

    await click(container.querySelector('button') as HTMLElement);

    expect(container.querySelector('output')?.textContent).toBe('1');
  });

  it('stays as it is when the owner does not pass the reported Viewport back', async () => {
    const container = await render(<ControlledViewportRoot accept={false} />);

    await click(container.querySelector('button') as HTMLElement);

    expect(container.querySelector('output')?.textContent).toBe('0.5');
  });
});

describe('a zoom limit that Timeline.Root gets in a later render', () => {
  it('stops the zoom of its View', async () => {
    const container = await render(<RootWithLaterLimit />);
    await click(button(container, 'Limit'));

    await click(button(container, 'Zoom in'));

    expect(container.querySelector('output')?.textContent).toBe('0.75');
  });
});

describe('a zoom limit that useCreateView gets in a later render', () => {
  it('stops the zoom of its View', async () => {
    const container = await render(<OwnViewWithLaterLimit />);
    await click(button(container, 'Limit'));

    await click(button(container, 'Zoom in'));

    expect(container.querySelector('output')?.textContent).toBe('0.75');
  });
});

describe('Timeline.Root with another View in its view prop than before', () => {
  it('throws', async () => {
    const container = await render(<RootWithSwappedView />);

    await expect(click(button(container, 'Swap'))).rejects.toThrow(
      '<Timeline.Root> got another View: its view prop must stay the same.',
    );
  });
});

describe('Timeline.Root with another Timeline in its timeline prop than before', () => {
  it('throws, as its View belongs to the first one', async () => {
    const container = await render(<RootWithSwappedTimeline />);

    await expect(click(button(container, 'Swap'))).rejects.toThrow(
      '<Timeline.Root> got another Timeline: its View belongs to the first one. Give the Root a key to start over with another.',
    );
  });
});

describe('a pan', () => {
  const items = [{ id: 'a', start: 2000, duration: 1000 }];

  function part(container: HTMLElement, name: string): HTMLElement {
    return container.querySelector(`[data-timelined="${name}"]`) as HTMLElement;
  }

  it('moves the content element of a lane', async () => {
    const container = await render(<RootWithOwnView items={items} />);

    await click(button(container, 'Pan'));

    expect(part(container, 'track-lane-content').style.transform).toBe('translateX(-50px)');
  });

  it('moves the content element of the Ruler', async () => {
    const container = await render(<RootWithOwnView items={items} />);

    await click(button(container, 'Pan'));

    expect(part(container, 'ruler-content').style.transform).toBe('translateX(-50px)');
  });

  it('leaves the Item elements where they are', async () => {
    const container = await render(<RootWithOwnView items={items} />);

    await click(button(container, 'Pan'));

    expect(itemElements(container)[0]?.style.transform).toBe('translateX(100px)');
  });
});

describe('the content element of a lane with base.css', () => {
  it('fills the lane, so an Item is as high as the lane', async () => {
    const container = await render(
      <Timeline.Provider defaultItems={[{ id: 'a', start: 0, duration: 1000 }]}>
        <Timeline.Root style={{ width: 400 }}>
          <Timeline.Tracks>
            {() => (
              <Timeline.Track>
                <Timeline.TrackLane style={{ height: 40 }} />
              </Timeline.Track>
            )}
          </Timeline.Tracks>
        </Timeline.Root>
      </Timeline.Provider>,
    );

    expect(itemElements(container)[0]?.getBoundingClientRect().height).toBe(40);
  });
});
