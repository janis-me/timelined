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

/** Renders into a fresh container in the page and returns the container. */
export async function render(node: ReactNode): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.replaceChildren(container);
  const root = createRoot(container);
  roots.push(root);
  await act(() => root.render(node));
  return container;
}

/** A real click, in the middle of the element or at a position inside it, with React's updates applied before it returns. */
export async function click(element: Element, position?: { x: number; y: number }): Promise<void> {
  await act(() => userEvent.click(element, position ? { position } : {}));
}

export function itemElements(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[data-timelined="item"]')];
}
