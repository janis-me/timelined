import { createTimeline, Timeline } from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { Clip, Editor, ItemCount, ProviderWithOwnTimeline, RootWithOwnTimeline } from './fixtures/components';
import { itemElements, render } from './fixtures/render';

const items = [
  { id: 'a', start: 0, duration: 1000, label: 'Intro' },
  { id: 'b', start: 2000, duration: 1000 },
];

function parts(container: HTMLElement, part: string): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(`[data-timelined="${part}"]`)];
}

describe('Timeline.Provider', () => {
  it('provides the Timeline from its timeline prop', async () => {
    const container = await render(<ProviderWithOwnTimeline items={items} />);

    expect(container.querySelector('output')?.textContent).toBe('a');
  });
});

describe('Timeline.Root', () => {
  it('renders a treegrid and passes HTML props to it', async () => {
    const container = await render(<Timeline.Root className="editor" />);

    const [root] = parts(container, 'root');
    expect(root?.getAttribute('role')).toBe('treegrid');
    expect(root?.className).toBe('editor');
  });

  it('says to assistive technology that several Items can be selected only while a Plugin can select them', async () => {
    const withSelection = await render(<Editor items={items} />);
    const multiselectable = parts(withSelection, 'root')[0]?.getAttribute('aria-multiselectable');
    const without = await render(<Timeline.Root />);

    expect([multiselectable, parts(without, 'root')[0]?.hasAttribute('aria-multiselectable')]).toEqual(['true', false]);
  });

  it('uses the Timeline from its timeline prop', async () => {
    const container = await render(<RootWithOwnTimeline items={items} />);

    expect(itemElements(container)[0]?.hasAttribute('data-selected')).toBe(true);
  });
});

describe('Timeline.Tracks', () => {
  it('renders one implicit Track with a lane for a Timeline without Tracks', async () => {
    const container = await render(
      <Timeline.Root>
        <Timeline.Tracks />
      </Timeline.Root>,
    );

    expect(parts(container, 'track').map(visibleTrack => visibleTrack.getAttribute('role'))).toEqual(['row']);
    expect(parts(container, 'track-lane')).toHaveLength(1);
  });

  it('renders one element per visible Track, with its level', async () => {
    const tracks = [{ id: 'video' }, { id: 'audio' }, { id: 'music', parentId: 'audio' }];

    const container = await render(<Editor items={[]} tracks={tracks} />);

    expect(parts(container, 'track').map(visibleTrack => visibleTrack.getAttribute('aria-level'))).toEqual([
      '1',
      '1',
      '2',
    ]);
  });

  it('gives its function child each visible Track', async () => {
    const container = await render(<Editor items={[]} tracks={[{ id: 'video' }, { id: 'audio' }]} />);

    const headers = parts(container, 'track-header');
    expect(headers.map(header => header.getAttribute('role'))).toEqual(['rowheader', 'rowheader']);
    expect(headers.map(header => header.firstChild?.textContent)).toEqual(['video', 'audio']);
  });
});

describe('a Track with base.css', () => {
  it('has a header as wide as --tl-header-width and a lane in the rest', async () => {
    const container = await render(<Editor items={[]} tracks={[{ id: 'video' }]} />);

    const [visibleTrack] = parts(container, 'track');
    const [header] = parts(container, 'track-header');
    const [lane] = parts(container, 'track-lane');
    const trackBox = (visibleTrack as HTMLElement).getBoundingClientRect();
    const headerBox = (header as HTMLElement).getBoundingClientRect();
    const laneBox = (lane as HTMLElement).getBoundingClientRect();
    expect(headerBox.width).toBe(100);
    expect(laneBox.left).toBe(headerBox.right);
    expect(laneBox.right).toBe(trackBox.right);
  });
});

describe('Timeline.TrackLane', () => {
  it('renders the Items of its Track in time order', async () => {
    const container = await render(
      <Editor
        tracks={[{ id: 'video' }, { id: 'audio' }]}
        items={[
          { id: 'late', start: 5000, duration: 1000, trackId: 'video' },
          { id: 'sound', start: 0, duration: 1000, trackId: 'audio' },
          { id: 'early', start: 1000, duration: 1000, trackId: 'video' },
        ]}
      />,
    );

    const lanes = parts(container, 'track-lane');
    expect(lanes.map(lane => itemElements(lane).map(element => element.textContent))).toEqual([
      ['early', 'late'],
      ['sound'],
    ]);
  });

  it('renders an Item as a gridcell with its label, or else its id, as content', async () => {
    const container = await render(<Editor items={items} />);

    const elements = itemElements(container);
    expect(elements.map(element => element.textContent)).toEqual(['Intro', 'b']);
    expect(elements.map(element => element.getAttribute('role'))).toEqual(['gridcell', 'gridcell']);
  });

  it('renders an Item with the component for its type', async () => {
    const container = await render(
      <Timeline.Provider
        defaultItems={[
          { id: 'a', start: 0, duration: 1000, type: 'clip' },
          { id: 'b', start: 2000, duration: 1000 },
        ]}
      >
        <Timeline.Root itemComponents={{ clip: Clip }}>
          <Timeline.Tracks />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    const elements = itemElements(container);
    expect(elements.map(element => element.textContent)).toEqual(['clip a', 'b']);
    expect(elements.map(element => element.className)).toEqual(['clip', '']);
  });
});

describe('Timeline.TrackLane in a Root that is 400 px wide, at 0.1 px per time unit and without overscan', () => {
  it('renders no element for an Item after the visible times', async () => {
    const container = await render(
      <Timeline.Provider
        defaultItems={[
          { id: 'visible', start: 0, duration: 1000 },
          { id: 'later', start: 4001, duration: 1000 },
        ]}
      >
        <Timeline.Root defaultViewport={{ zoom: 0.1 }} overscan={0} style={{ width: 400 }}>
          <Timeline.Tracks />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    expect(itemElements(container).map(element => element.textContent)).toEqual(['visible']);
  });
});

describe('Timeline.TrackLane far below the visible part of the page', () => {
  it('renders no Item elements', async () => {
    const container = await render(
      <Timeline.Provider defaultItems={[{ id: 'a', start: 0, duration: 1000 }]}>
        <div style={{ height: window.innerHeight * 5 }} />
        <Timeline.Root style={{ width: 400 }}>
          <Timeline.Tracks />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    expect(itemElements(container)).toEqual([]);
  });
});

describe('Timeline.TrackLane with base.css', () => {
  it('is not scrolled sideways by the browser when an Item to the right of its visible part gets the focus', async () => {
    const container = await render(
      <Timeline.Provider defaultItems={[{ id: 'right', start: 6000, duration: 1000 }]}>
        <Timeline.Root defaultViewport={{ zoom: 0.1 }} style={{ width: 400 }}>
          <Timeline.Tracks />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    itemElements(container)[0]?.focus();

    expect(container.querySelector('[data-timelined="track-lane"]')?.scrollLeft).toBe(0);
  });
});

describe('Timeline.TrackLane with a component for the type `default`', () => {
  it('renders an Item without a type with that component', async () => {
    const container = await render(
      <Timeline.Provider defaultItems={[{ id: 'a', start: 0, duration: 1000 }]}>
        <Timeline.Root itemComponents={{ default: Clip }}>
          <Timeline.Tracks />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    expect(itemElements(container).map(element => element.textContent)).toEqual(['clip a']);
  });
});

describe('a Part outside the Part it needs', () => {
  it('throws an error that names both', async () => {
    await expect(
      render(
        <Timeline.Root>
          <Timeline.TrackLane />
        </Timeline.Root>,
      ),
    ).rejects.toThrow('<Timeline.TrackLane> must be rendered inside a <Timeline.Tracks>.');
  });
});

describe('useTimeline outside a Provider and a Root', () => {
  it('throws an error that names both', async () => {
    await expect(render(<ItemCount />)).rejects.toThrow(
      'useTimeline must be called inside a <Timeline.Provider> or a <Timeline.Root>.',
    );
  });
});

describe('Timeline.Root whose timeline prop is removed', () => {
  it('throws, as it has no Timeline of its own', async () => {
    const container = document.createElement('div');
    document.body.replaceChildren(container);
    const root = createRoot(container);
    await act(() => root.render(<Timeline.Root timeline={createTimeline()} />));

    await expect(act(async () => root.render(<Timeline.Root />))).rejects.toThrow(
      '<Timeline.Root> lost its Timeline: its timeline prop or the Provider above it was removed.',
    );
    await act(() => root.unmount());
  });
});

describe('the View options of Timeline.Root', () => {
  it('set the zoom and the start that Items are positioned with', async () => {
    const container = await render(
      <Timeline.Provider defaultItems={[{ id: 'a', start: 3000, duration: 1000 }]}>
        <Timeline.Root defaultViewport={{ start: 1000, zoom: 0.05 }}>
          <Timeline.Tracks />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    const [a] = itemElements(container);
    expect(a?.style.transform).toBe('translateX(100px)');
    expect(a?.style.width).toBe('50px');
  });
});

describe('Timeline.Item', () => {
  it('marks the element of a Point with data-point, and not that of a Span', async () => {
    const container = await render(<Editor items={[...items, { id: 'marker', start: 5000 }]} />);

    expect(itemElements(container).map(element => element.hasAttribute('data-point'))).toEqual([false, false, true]);
  });
});

describe('the setup of a Plugin in React', () => {
  it('runs while a Provider of its Timeline is on the page, and is undone when it goes', async () => {
    const undo = vi.fn();
    const setup = vi.fn(() => undo);
    const timeline = createTimeline({ plugins: [...editorPreset(), { name: 'setup', setup }] });
    const container = document.createElement('div');
    document.body.replaceChildren(container);
    const root = createRoot(container);
    await act(() => root.render(<Timeline.Provider timeline={timeline} />));
    const whileShown = [setup.mock.calls.length, undo.mock.calls.length];

    await act(() => root.unmount());

    expect([whileShown, undo.mock.calls.length]).toEqual([[1, 0], 1]);
  });
});
