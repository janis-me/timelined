import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Editor } from './fixtures/components';
import { click, itemElements, render } from './fixtures/render';

const tracks = [{ id: 't1' }, { id: 't2' }];
const items = [{ id: 'a', trackId: 't1', start: 0, duration: 1000 }];

function laneTexts(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('[data-timelined="track-lane"]')].map(lane => lane.textContent);
}

function changeButton(container: HTMLElement): HTMLElement {
  return [...container.querySelectorAll('button')].find(element => element.textContent === 'Change') as HTMLElement;
}

describe('an Item that moves to another Track', () => {
  it('has its element in the lane of that Track', async () => {
    const container = await render(
      <Editor items={items} tracks={tracks} write={tx => tx.updateItem('a', { trackId: 't2' })} />,
    );

    await click(changeButton(container));

    expect(laneTexts(container)).toEqual(['', 'a']);
  });

  it('is in the lane where a drag with the mouse released it', async () => {
    // Selected from the start: the text of the Selection above the Timeline would move the lanes during the drag.
    const container = await render(<Editor items={items} tracks={tracks} selected />);
    const second = container.querySelectorAll<HTMLElement>('[data-timelined="track-lane"]')[1] as HTMLElement;

    await act(() =>
      userEvent.dragAndDrop(itemElements(container)[0] as HTMLElement, second, {
        sourcePosition: { x: 10, y: 10 },
        targetPosition: { x: 60, y: 10 },
      }),
    );

    expect(laneTexts(container)).toEqual(['', 'a']);
    expect(itemElements(container)[0]?.style.transform).toBe('translateX(50px)');
  });

  it('keeps the focus of the browser when a grab with keys dropped it there', async () => {
    const container = await render(<Editor items={items} tracks={tracks} />);
    await click(itemElements(container)[0] as HTMLElement);

    await act(() => userEvent.keyboard('{Alt>}{Enter}{/Alt}{ArrowDown}{Enter}'));

    expect(laneTexts(container)).toEqual(['', 'a']);
    expect(document.activeElement).toBe(itemElements(container)[0]);
  });

  it('keeps the focus of the browser when a key moved it', async () => {
    const container = await render(<Editor items={items} tracks={tracks} />);
    await click(itemElements(container)[0] as HTMLElement);

    await act(() => userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}'));

    expect(laneTexts(container)).toEqual(['', 'a']);
    expect(document.activeElement).toBe(itemElements(container)[0]);
  });
});
