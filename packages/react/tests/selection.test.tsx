import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';
import { Editor } from './fixtures/components';
import { click, itemElements, render } from './fixtures/render';

const items = [
  { id: 'a', start: 0, duration: 1000 },
  { id: 'b', start: 2000, duration: 1000 },
];

function selectedIds(container: HTMLElement): string | null | undefined {
  return container.querySelector('output')?.textContent;
}

describe('a click on an Item element', () => {
  it('marks that element as selected, and no other', async () => {
    const container = await render(<Editor items={items} />);
    const [a, b] = itemElements(container);

    await click(b as HTMLElement);

    expect(a?.hasAttribute('data-selected')).toBe(false);
    expect(b?.hasAttribute('data-selected')).toBe(true);
    expect(b?.getAttribute('aria-selected')).toBe('true');
  });

  it('updates useSelection in a component outside the Root', async () => {
    const container = await render(<Editor items={items} />);

    await click(itemElements(container)[0] as HTMLElement);

    expect(selectedIds(container)).toBe('a');
  });

  it('selects the Item under StrictMode, which registers every element twice', async () => {
    const container = await render(
      <StrictMode>
        <Editor items={items} />
      </StrictMode>,
    );

    await click(itemElements(container)[1] as HTMLElement);

    expect(selectedIds(container)).toBe('b');
    expect(itemElements(container)[1]?.hasAttribute('data-selected')).toBe(true);
  });
});

describe('a click on the empty part of a lane', () => {
  it('clears the Selection', async () => {
    const container = await render(<Editor items={items} selected />);

    // The Items are at 0 to 100 px and at 200 to 300 px.
    await click(container.querySelector('[data-timelined="track-lane"]') as HTMLElement, { x: 150, y: 20 });

    expect(selectedIds(container)).toBe('');
  });
});

describe('a click on a button in a Track header', () => {
  it('leaves the Selection alone', async () => {
    const container = await render(<Editor items={items} selected />);

    await click(container.querySelector('button') as HTMLElement);

    expect(selectedIds(container)).toBe('a');
  });
});
