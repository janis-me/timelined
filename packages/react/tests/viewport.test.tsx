import { Timeline } from '@timelined/react';
import { describe, expect, it } from 'vitest';
import { ZoomControl } from './fixtures/components';
import { click, render } from './fixtures/render';

describe('useViewport', () => {
  it('gives the Viewport of the Root around it', async () => {
    const container = await render(
      <Timeline.Root defaultZoom={0.5}>
        <ZoomControl />
      </Timeline.Root>,
    );

    expect(container.querySelector('output')?.textContent).toBe('0.5');
  });

  it('renders again when the Viewport changes', async () => {
    const container = await render(
      <Timeline.Root defaultZoom={0.5}>
        <ZoomControl />
      </Timeline.Root>,
    );

    await click(container.querySelector('button') as HTMLElement);

    expect(container.querySelector('output')?.textContent).toBe('1');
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
      <Timeline.Root defaultZoom={0.5} maxZoom={0.75}>
        <ZoomControl />
      </Timeline.Root>,
    );

    await click(container.querySelector('button') as HTMLElement);

    expect(container.querySelector('output')?.textContent).toBe('0.75');
  });
});
