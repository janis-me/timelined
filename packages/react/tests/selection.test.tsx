import { Timeline } from '@timelined/react';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';
import { EditorWithOwnTimeline, ProviderWithOwnTimeline, SelectedIds } from './fixtures/components';
import { click, itemElements, render } from './fixtures/render';

const items = [
  { id: 'a', start: 0, duration: 1000, label: 'Intro' },
  { id: 'b', start: 2000, duration: 1000 },
];

describe('Timeline.TrackLane', () => {
  it('renders one gridcell per Item, with the label or else the id as its content', async () => {
    const container = await render(
      <Timeline.Provider defaultItems={items}>
        <Timeline.Root>
          <Timeline.TrackLane />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    const elements = itemElements(container);
    expect(elements.map(element => element.textContent)).toEqual(['Intro', 'b']);
    expect(elements.map(element => element.getAttribute('role'))).toEqual(['gridcell', 'gridcell']);
  });
});

describe('a click on an Item element', () => {
  it('marks that element as selected, and no other', async () => {
    const container = await render(
      <Timeline.Provider defaultItems={items}>
        <Timeline.Root>
          <Timeline.TrackLane />
        </Timeline.Root>
      </Timeline.Provider>,
    );
    const [a, b] = itemElements(container);

    await click(b as HTMLElement);

    expect(a?.hasAttribute('data-selected')).toBe(false);
    expect(b?.hasAttribute('data-selected')).toBe(true);
    expect(b?.getAttribute('aria-selected')).toBe('true');
  });

  it('updates useSelection in a component outside the Root', async () => {
    const container = await render(
      <Timeline.Provider defaultItems={items}>
        <SelectedIds />
        <Timeline.Root>
          <Timeline.TrackLane />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    await click(itemElements(container)[0] as HTMLElement);

    expect(container.querySelector('output')?.textContent).toBe('a');
  });

  it('selects the Item under StrictMode, which registers every element twice', async () => {
    const container = await render(
      <StrictMode>
        <Timeline.Provider defaultItems={items}>
          <SelectedIds />
          <Timeline.Root>
            <Timeline.TrackLane />
          </Timeline.Root>
        </Timeline.Provider>
      </StrictMode>,
    );

    await click(itemElements(container)[1] as HTMLElement);

    expect(container.querySelector('output')?.textContent).toBe('b');
    expect(itemElements(container)[1]?.hasAttribute('data-selected')).toBe(true);
  });
});

describe('Timeline.Provider', () => {
  it('provides the Timeline from its timeline prop', async () => {
    const container = await render(<ProviderWithOwnTimeline items={items} />);

    expect(container.querySelector('output')?.textContent).toBe('a');
  });
});

describe('Timeline.Root', () => {
  it('renders a treegrid and passes HTML props to it', async () => {
    const container = await render(
      <Timeline.Root className="editor">
        <Timeline.TrackLane />
      </Timeline.Root>,
    );

    const root = container.querySelector('[data-timelined="root"]');
    expect(root?.getAttribute('role')).toBe('treegrid');
    expect(root?.className).toBe('editor');
  });

  it('uses the Timeline from its timeline prop', async () => {
    const container = await render(<EditorWithOwnTimeline items={items} />);

    expect(itemElements(container)[0]?.hasAttribute('data-selected')).toBe(true);
  });
});
