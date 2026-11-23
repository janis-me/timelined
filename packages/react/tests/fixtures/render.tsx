import '@timelined/react/base.css';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';

// Tells React that `act` is in use, so updates outside of it are reported.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await act(() => root.unmount());
  }
});

/** Renders into a fresh container in the page, waits for the layout, and returns the container. */
export async function render(node: ReactNode): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.replaceChildren(container);
  const root = createRoot(container);
  roots.push(root);
  await act(() => root.render(node));
  await layout();
  return container;
}

/** A real click, in the middle of the element or at a position inside it, with React's updates applied before it returns. */
export async function click(element: Element, position?: { x: number; y: number }): Promise<void> {
  await act(() => userEvent.click(element, position ? { position } : {}));
}

export function itemElements(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[data-timelined="item"]')];
}

/** Waits until the browser has laid out the page and the View has its width, which Items and ticks need to render. */
async function layout(): Promise<void> {
  await act(async () => {
    for (let frames = 0; frames < 2; frames++) {
      await new Promise(resolve => {
        requestAnimationFrame(resolve);
      });
    }
  });
}
