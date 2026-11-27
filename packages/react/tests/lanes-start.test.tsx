import { Timeline } from '@timelined/react';
import type { CSSProperties } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from './fixtures/render';

/** A Timeline with a header column of 100 px, a Ruler and a Playhead, in a page that reads in `dir`. */
function renderWithHeaders(dir: 'ltr' | 'rtl' = 'ltr'): Promise<HTMLElement> {
  return render(
    <div dir={dir}>
      <Timeline.Root style={{ width: 500, '--tl-header-width': '100px' } as CSSProperties}>
        <Timeline.Ruler />
        <Timeline.Tracks>
          {() => (
            <Timeline.Track>
              <Timeline.TrackHeader>Track</Timeline.TrackHeader>
              <Timeline.TrackLane />
            </Timeline.Track>
          )}
        </Timeline.Tracks>
        <Timeline.Playhead />
      </Timeline.Root>
    </div>,
  );
}

function box(container: HTMLElement, name: string): DOMRect {
  return (container.querySelector(`[data-timelined="${name}"]`) as HTMLElement).getBoundingClientRect();
}

describe('the parts over the lanes, with base.css', () => {
  it('start where the lanes start, after the header column', async () => {
    const container = await renderWithHeaders();

    const lane = box(container, 'track-lane').left;
    expect([box(container, 'ruler').left, box(container, 'playhead').left]).toEqual([lane, lane]);
  });

  it('start where the lanes start in a page that reads right to left, with the header column on the right', async () => {
    const container = await renderWithHeaders('rtl');

    const lane = box(container, 'track-lane').left;
    expect([box(container, 'ruler').left, box(container, 'playhead').left]).toEqual([lane, lane]);
  });

  it('make the Ruler as wide as the lanes', async () => {
    const container = await renderWithHeaders();

    expect(box(container, 'ruler').width).toBe(box(container, 'track-lane').width);
  });

  describe('with a reset of the app that sets the margin of every element to 0', () => {
    // As the Preflight of Tailwind does, in a layer that comes after the one of base.css.
    const reset = Object.assign(document.createElement('style'), { textContent: '@layer reset { * { margin: 0; } }' });
    afterEach(() => reset.remove());

    it('still start where the lanes start', async () => {
      document.head.append(reset);
      const container = await renderWithHeaders();

      const lane = box(container, 'track-lane').left;
      expect([box(container, 'ruler').left, box(container, 'playhead').left]).toEqual([lane, lane]);
    });
  });
});
