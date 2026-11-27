import { Timeline } from '@timelined/react';
import { act, type CSSProperties } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { Player } from './fixtures/components';
import { click, render } from './fixtures/render';

function part(container: HTMLElement, name: string): HTMLElement {
  return container.querySelector(`[data-timelined="${name}"]`) as HTMLElement;
}

function button(container: HTMLElement, label: string): HTMLElement {
  return [...container.querySelectorAll('button')].find(element => element.textContent === label) as HTMLElement;
}

describe('Timeline.Playhead', () => {
  it('is at the px of the current time', async () => {
    const container = await render(<Player />);

    await click(button(container, 'Seek'));

    expect(part(container, 'playhead').style.transform).toBe('translateX(150px)');
  });

  it('passes HTML props to its element', async () => {
    const container = await render(
      <Timeline.Root>
        <Timeline.Playhead className="line" />
      </Timeline.Root>,
    );

    expect(part(container, 'playhead').className).toBe('line');
  });
});

describe('Timeline.Playhead with base.css', () => {
  it('is at the left edge of the lanes at the start of the Viewport', async () => {
    const container = await render(<Player style={{ width: 500, '--tl-header-width': '100px' } as CSSProperties} />);

    const lane = part(container, 'track-lane').getBoundingClientRect();
    expect(part(container, 'playhead').getBoundingClientRect().left).toBe(lane.left);
  });

  it('is at the left edge of the lanes in a page that reads right to left', async () => {
    const container = await render(
      <div dir="rtl">
        <Player style={{ width: 500, '--tl-header-width': '100px' } as CSSProperties} />
      </div>,
    );

    const lane = part(container, 'track-lane').getBoundingClientRect();
    expect(part(container, 'playhead').getBoundingClientRect().left).toBe(lane.left);
  });

  it('is as high as the Root', async () => {
    const container = await render(<Player />);

    const root = part(container, 'root').getBoundingClientRect();
    expect(part(container, 'playhead').getBoundingClientRect().height).toBe(root.height);
  });
});

describe('a click on Timeline.Ruler', () => {
  it('moves the Playhead to the time under the pointer', async () => {
    const container = await render(<Player />);

    await click(part(container, 'ruler'), { x: 200, y: 5 });

    expect(part(container, 'playhead').style.transform).toBe('translateX(200px)');
  });
});

describe('useTime', () => {
  it('gives the current time and renders again after a seek', async () => {
    const container = await render(<Player />);

    await click(button(container, 'Seek'));

    expect(container.querySelector('output')?.textContent).toContain('1500 ');
  });
});

describe('usePlaying', () => {
  it('tells whether the Clock is playing and renders again when that changes', async () => {
    const container = await render(<Player />);

    await click(button(container, 'Toggle'));

    expect(container.querySelector('output')?.textContent).toContain(' playing ');
  });
});

describe('the keyTarget prop of Timeline.Root', () => {
  it('makes a key work while the focus is outside the Root, with the document as the target', async () => {
    const container = await render(<Player keyTarget={document} />);

    await act(() => userEvent.keyboard(' '));

    expect(container.querySelector('output')?.textContent).toContain(' playing ');
  });

  it('is what a key outside the Root needs: without it the key does nothing', async () => {
    const container = await render(<Player />);

    await act(() => userEvent.keyboard(' '));

    expect(container.querySelector('output')?.textContent).toContain(' paused ');
  });
});

describe('Timeline.Time', () => {
  it('shows the current time in the format of the TimeModel', async () => {
    const container = await render(<Player />);

    await click(button(container, 'Seek'));

    expect(part(container, 'time').textContent).toBe('0:01.500');
  });
});
