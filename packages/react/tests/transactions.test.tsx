import { describe, expect, it } from 'vitest';
import { Editor } from './fixtures/components';
import { click, itemElements, render } from './fixtures/render';

const items = [
  { id: 'a', start: 0, duration: 1000 },
  { id: 'b', start: 2000, duration: 1000 },
];

function changeButton(container: HTMLElement): HTMLElement {
  return [...container.querySelectorAll('button')].find(button => button.textContent === 'Change') as HTMLElement;
}

describe('after a Transaction', () => {
  it('an added Item has an element at its time', async () => {
    const container = await render(
      <Editor items={items} write={tx => tx.addItem({ id: 'c', start: 1000, duration: 500 })} />,
    );

    await click(changeButton(container));

    const elements = itemElements(container);
    expect(elements.map(element => element.textContent)).toEqual(['a', 'c', 'b']);
    expect(elements[1]?.style.transform).toBe('translateX(100px)');
  });

  it('a removed Item has no element', async () => {
    const container = await render(<Editor items={items} write={tx => tx.removeItem('a')} />);

    await click(changeButton(container));

    expect(itemElements(container).map(element => element.textContent)).toEqual(['b']);
  });

  it('an Item with a new label shows it', async () => {
    const container = await render(<Editor items={items} write={tx => tx.updateItem('a', { label: 'Intro' })} />);

    await click(changeButton(container));

    expect(itemElements(container).map(element => element.textContent)).toEqual(['Intro', 'b']);
  });

  it('a moved Item keeps its element, at the new time', async () => {
    const container = await render(<Editor items={items} write={tx => tx.updateItem('a', { start: 500 })} />);
    const [before] = itemElements(container);

    await click(changeButton(container));

    const [after] = itemElements(container);
    expect(after).toBe(before);
    expect(after?.style.transform).toBe('translateX(50px)');
  });
});
