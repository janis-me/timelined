import { createTimeline, type Item, Timeline } from '@timelined/react';
import { act, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AllParts, HandleRefByLabel, SeekOnDragRuler } from './fixtures/components';
import { partElements } from './fixtures/part-elements';
import { render } from './fixtures/render';

const parts = [
  'root',
  'tracks',
  'track',
  'track-header',
  'track-lane',
  'item',
  'resize-handle',
  'ruler',
  'tick',
  'playhead',
  'snap-guide',
  'time',
];

beforeEach(() => {
  partElements.clear();
});

describe('a ref on a Part', () => {
  it.for(parts)('gets the element of %s', async part => {
    await render(<AllParts />);

    expect(partElements.get(part)?.getAttribute('data-timelined')).toBe(part);
  });

  it('leaves the element to the DOM package, which still positions an Item', async () => {
    await render(<AllParts />);

    expect((partElements.get('item') as HTMLElement | undefined)?.style.width).toMatch(/px$/);
  });

  it('is called with null when the Part goes away', async () => {
    const ref = vi.fn();
    const container = document.createElement('div');
    document.body.replaceChildren(container);
    const root = createRoot(container);
    await act(() => root.render(<Timeline.Root ref={ref} />));

    await act(() => root.unmount());

    expect(ref.mock.calls.map(([element]) => element?.getAttribute('data-timelined') ?? null)).toEqual(['root', null]);
  });
});

describe('a ref on a Part that changes between renders', () => {
  it('does not set up the element of the Part again, so a drag goes on', async () => {
    const container = document.createElement('div');
    document.body.replaceChildren(container);
    const root = createRoot(container);
    await act(() => root.render(<Timeline.Root ref={() => undefined} />));
    const element = container.querySelector('[data-timelined="root"]') as HTMLElement;
    const added = vi.spyOn(element, 'addEventListener');
    const removed = vi.spyOn(element, 'removeEventListener');

    await act(() => root.render(<Timeline.Root ref={() => undefined} />));

    expect([added.mock.calls.length, removed.mock.calls.length]).toEqual([0, 0]);
    await act(() => root.unmount());
  });

  it('gives the element to the new ref and null to the old one', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const container = document.createElement('div');
    document.body.replaceChildren(container);
    const root = createRoot(container);
    await act(() => root.render(<Timeline.Root ref={first} />));

    await act(() => root.render(<Timeline.Root ref={second} />));

    const name = (element: Element | null) => element?.getAttribute('data-timelined') ?? null;
    expect([
      first.mock.calls.map(([element]) => name(element)),
      second.mock.calls.map(([element]) => name(element)),
    ]).toEqual([['root', null], ['root']]);
    await act(() => root.unmount());
  });
});

describe('a ref on a Part that changes together with what the Part sets up', () => {
  it('gives the element to the old ref only once and then to the new one', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const container = document.createElement('div');
    document.body.replaceChildren(container);
    const root = createRoot(container);
    await act(() => root.render(<SeekOnDragRuler seekOnDrag={true} rulerRef={first} />));

    await act(() => root.render(<SeekOnDragRuler seekOnDrag={false} rulerRef={second} />));

    const name = (element: Element | null) => element?.getAttribute('data-timelined') ?? null;
    expect([
      first.mock.calls.map(([element]) => name(element)),
      second.mock.calls.map(([element]) => name(element)),
    ]).toEqual([['ruler', null], ['ruler']]);
    await act(() => root.unmount());
  });
});

describe('an object ref on a Part', () => {
  it('gets the element, and null when the Part goes away', async () => {
    const ref = createRef<HTMLDivElement>();
    const container = document.createElement('div');
    document.body.replaceChildren(container);
    const root = createRoot(container);
    await act(() => root.render(<Timeline.Root ref={ref} />));
    const shown = ref.current?.getAttribute('data-timelined');

    await act(() => root.unmount());

    expect([shown, ref.current]).toEqual(['root', null]);
  });
});

describe('a callback ref on a Part that returns a cleanup', () => {
  it('gets the cleanup called when the Part goes away, instead of a call with null', async () => {
    const cleanup = vi.fn();
    const ref = vi.fn((_element: HTMLDivElement | null) => cleanup);
    const container = document.createElement('div');
    document.body.replaceChildren(container);
    const root = createRoot(container);
    await act(() => root.render(<Timeline.Root ref={ref} />));

    await act(() => root.unmount());

    const name = (element: Element | null) => element?.getAttribute('data-timelined') ?? null;
    expect([ref.mock.calls.map(([element]) => name(element)), cleanup.mock.calls.length]).toEqual([['root'], 1]);
  });
});

describe('a ref on a ResizeHandle that changes while its Item is a Point', () => {
  it('gets the element once the Item is a Span again, and the old ref does not', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const items: Item[] = [{ id: 'a', start: 0, duration: 1000 }];
    const timeline = createTimeline({ defaultItems: items });
    await render(<HandleRefByLabel timeline={timeline} first={first} second={second} />);
    // The ref changes in the same render in which the Item becomes a Point, so the handle has no element then.
    await act(() => timeline.transact(tx => tx.putItem({ id: 'a', start: 0, label: 'second' })));

    await act(() => timeline.transact(tx => tx.putItem({ id: 'a', start: 0, duration: 1000, label: 'second' })));

    const name = (element: Element | null) => element?.getAttribute('data-timelined') ?? null;
    expect([
      first.mock.calls.map(([element]) => name(element)),
      second.mock.calls.map(([element]) => name(element)),
    ]).toEqual([['resize-handle', null], ['resize-handle']]);
  });
});
