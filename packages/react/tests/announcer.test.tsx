import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Editor } from './fixtures/components';
import { click, itemElements, render } from './fixtures/render';

const items = [{ id: 'a', start: 0, duration: 1000, label: 'Interview' }];

function announcer(container: HTMLElement): HTMLElement | null {
  return container.querySelector('[data-timelined="announcer"]');
}

describe('the live region of Timeline.Root', () => {
  it('is on the page from the start, empty, and polite', async () => {
    const container = await render(<Editor items={items} />);
    const region = announcer(container);

    expect([
      region?.getAttribute('role'),
      region?.getAttribute('aria-live'),
      region?.getAttribute('aria-atomic'),
      region?.textContent,
    ]).toEqual(['status', 'polite', 'true', '']);
  });

  it('is outside the treegrid, which may only hold rows', async () => {
    const container = await render(<Editor items={items} />);

    expect(announcer(container)?.closest('[role="treegrid"]')).toBeNull();
  });

  it('announces a grab with keys', async () => {
    const container = await render(<Editor items={items} />);
    await click(itemElements(container)[0] as HTMLElement);

    await act(async () => {
      await userEvent.keyboard('{Alt>}{Enter}{/Alt}');
      await new Promise(resolve => setTimeout(resolve, 300));
    });

    expect(announcer(container)?.textContent).toMatch(/^Grabbed Interview\./);
  });
});
