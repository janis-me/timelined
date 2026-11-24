import { describe, expect, it } from 'vitest';
import { ControlledEditor, ControlledHookEditor, Editor } from './fixtures/components';
import { click, itemElements, render } from './fixtures/render';

const items = [
  { id: 'a', start: 0, duration: 1000 },
  { id: 'b', start: 2000, duration: 1000 },
];

function button(container: HTMLElement, label: string): HTMLElement {
  return [...container.querySelectorAll('button')].find(element => element.textContent === label) as HTMLElement;
}

function changeButton(container: HTMLElement): HTMLElement {
  return button(container, 'Change');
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

describe('with controlled Items', () => {
  it('an Item moves when the owner passes the change back', async () => {
    const container = await render(
      <ControlledEditor items={items} accept write={tx => tx.updateItem('a', { start: 500 })} />,
    );

    await click(changeButton(container));

    expect(itemElements(container)[0]?.style.transform).toBe('translateX(50px)');
  });

  it('an Item stays where it is when the owner does not pass the change back', async () => {
    const container = await render(
      <ControlledEditor items={items} accept={false} write={tx => tx.updateItem('a', { start: 500 })} />,
    );

    await click(changeButton(container));

    expect(itemElements(container)[0]?.style.transform).toBe('translateX(0px)');
  });

  it('an added Item has an element when the owner passes the change back', async () => {
    const container = await render(
      <ControlledEditor items={items} accept write={tx => tx.addItem({ id: 'c', start: 5000 })} />,
    );

    await click(changeButton(container));

    expect(itemElements(container).map(element => element.textContent)).toEqual(['a', 'b', 'c']);
  });

  it('an Item moves without the owner once the Provider no longer gets the items prop', async () => {
    const container = await render(
      <ControlledEditor items={items} accept={false} write={tx => tx.updateItem('a', { start: 500 })} />,
    );

    await click(button(container, 'Release'));
    await click(changeButton(container));

    expect(itemElements(container)[0]?.style.transform).toBe('translateX(50px)');
  });

  it('an Item of a Timeline from useCreateTimeline moves when the owner passes the change back', async () => {
    const container = await render(
      <ControlledHookEditor items={items} write={tx => tx.updateItem('a', { start: 500 })} />,
    );

    await click(changeButton(container));

    expect(itemElements(container)[0]?.style.transform).toBe('translateX(50px)');
  });
});
