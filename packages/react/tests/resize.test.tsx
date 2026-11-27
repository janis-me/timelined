import { createTimeline } from '@timelined/react';
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Clips } from './fixtures/components';
import { itemElements, render } from './fixtures/render';

function handles(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[data-timelined="resize-handle"]')];
}

describe('Timeline.ResizeHandle', () => {
  it('renders an element for its edge inside the Item', async () => {
    const container = await render(<Clips items={[{ id: 'a', start: 0, duration: 1000 }]} />);

    expect(handles(container).map(handle => [handle.dataset.edge, handle.parentElement?.dataset.timelined])).toEqual([
      ['start', 'item'],
      ['end', 'item'],
    ]);
  });

  it('renders nothing for a Point, which has no edges', async () => {
    const container = await render(<Clips items={[{ id: 'marker', start: 1000 }]} />);

    expect(handles(container)).toEqual([]);
  });

  it('renders nothing for an edge that the options of the Item do not let a resize move', async () => {
    const container = await render(
      <Clips items={[{ id: 'a', start: 0, duration: 1000, options: { resizable: 'end' } }]} />,
    );

    expect(handles(container).map(handle => handle.dataset.edge)).toEqual(['end']);
  });

  it('goes when a Plugin added later keeps Items from being resized', async () => {
    const timeline = createTimeline({ defaultItems: [{ id: 'a', start: 0, duration: 1000 }] });
    const container = await render(<Clips items={[]} timeline={timeline} />);

    await act(() => {
      timeline.use({ name: 'fixed', itemOptions: { resizable: 'none' } });
    });

    expect(handles(container)).toEqual([]);
  });

  it('goes when the options of its Track keep Items from being resized', async () => {
    const timeline = createTimeline({
      defaultTracks: [{ id: 't' }],
      defaultItems: [{ id: 'a', trackId: 't', start: 0, duration: 1000 }],
    });
    const container = await render(<Clips items={[]} timeline={timeline} />);

    await act(() => {
      timeline.transact(tx => tx.updateTrack('t', { itemOptions: { resizable: 'none' } }));
    });

    expect(handles(container)).toEqual([]);
  });

  it('is hidden from assistive technology: the resize Command is the way without a pointer', async () => {
    const container = await render(<Clips items={[{ id: 'a', start: 0, duration: 1000 }]} />);

    expect(handles(container).map(handle => handle.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
  });

  it('makes the Item longer when a drag with the mouse moves the end', async () => {
    const container = await render(<Clips items={[{ id: 'a', start: 0, duration: 1000 }]} />);
    const end = handles(container)[1] as HTMLElement;
    const lane = container.querySelector<HTMLElement>('[data-timelined="track-lane"]') as HTMLElement;

    await act(() =>
      userEvent.dragAndDrop(end, lane, { sourcePosition: { x: 4, y: 10 }, targetPosition: { x: 146, y: 10 } }),
    );

    expect(itemElements(container)[0]?.style.width).toBe('150px');
  });
});
