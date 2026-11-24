import { Timeline } from '@timelined/react';
import { describe, expect, it } from 'vitest';
import {
  ControlledViewportRoot,
  OwnViewWithLaterLimit,
  RootWithLaterLimit,
  RootWithOwnView,
  RootWithSwappedView,
  ZoomControl,
} from './fixtures/components';
import { click, itemElements, render } from './fixtures/render';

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

describe('useView', () => {
  it('throws outside a Root', async () => {
    await expect(render(<ZoomControl />)).rejects.toThrow('useView needs a <Timeline.Root> above it.');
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

    await click(container.querySelector('button') as HTMLElement);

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

function button(container: HTMLElement, label: string): HTMLElement {
  return [...container.querySelectorAll('button')].find(element => element.textContent === label) as HTMLElement;
}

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
      '<Timeline.Root> got another View: its view prop has to stay the same.',
    );
  });
});
