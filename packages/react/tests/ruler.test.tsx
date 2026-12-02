import { createTimeline, createView, Timeline } from '@timelined/react';
import { act, type CSSProperties, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { render } from './fixtures/render';

// 400 px at 0.1 px per ms are 4000 ms, and without overscan only those are rendered. Ticks are 100 ms apart, and every 1000 ms one is major.
function renderRuler(ruler: ReactNode, style?: CSSProperties, dir: 'ltr' | 'rtl' = 'ltr'): Promise<HTMLElement> {
  return render(
    <div dir={dir}>
      <Timeline.Root defaultViewport={{ zoom: 0.1 }} overscan={0} style={{ width: 400, ...style }}>
        {ruler}
        <Timeline.Tracks />
      </Timeline.Root>
    </div>,
  );
}

function ticks(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[data-timelined="tick"]')];
}

describe('Timeline.Ruler', () => {
  it('renders an element for each tick of the View', async () => {
    const container = await renderRuler(<Timeline.Ruler />);

    expect(ticks(container)).toHaveLength(41);
  });

  it('is hidden from assistive technology', async () => {
    const container = await renderRuler(<Timeline.Ruler />);

    expect(container.querySelector('[data-timelined="ruler"]')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('passes HTML props to its element', async () => {
    const container = await renderRuler(<Timeline.Ruler className="scale" />);

    expect(container.querySelector('[data-timelined="ruler"]')?.className).toBe('scale');
  });

  it('renders each tick with its function child', async () => {
    const container = await renderRuler(
      <Timeline.Ruler>
        {tick => <Timeline.Tick>{tick.level === 'major' ? tick.time : null}</Timeline.Tick>}
      </Timeline.Ruler>,
    );

    expect(ticks(container)[10]?.textContent).toBe('1000');
  });
});

describe('Timeline.Ruler with base.css', () => {
  const withHeaders = { width: 500, '--tl-header-width': '100px' } as CSSProperties;

  function leftEdges(container: HTMLElement): number[] {
    return ['ruler', 'track-lane'].map(
      part => (container.querySelector(`[data-timelined="${part}"]`) as HTMLElement).getBoundingClientRect().left,
    );
  }

  it('starts where the lanes start, after the header column', async () => {
    const container = await renderRuler(<Timeline.Ruler />, withHeaders);

    const [ruler, lane] = leftEdges(container);
    expect(ruler).toBe(lane);
  });

  it('starts where the lanes start in a page that reads right to left', async () => {
    const container = await renderRuler(<Timeline.Ruler />, withHeaders, 'rtl');

    const [ruler, lane] = leftEdges(container);
    expect(ruler).toBe(lane);
  });
});

describe('Timeline.Tick', () => {
  it('is at the px of its time', async () => {
    const container = await renderRuler(<Timeline.Ruler />);

    expect(ticks(container)[10]?.style.transform).toBe('translateX(100px)');
  });

  it('shows the label of a major tick', async () => {
    const container = await renderRuler(<Timeline.Ruler />);

    expect(ticks(container)[10]?.textContent).toBe('0:01');
  });

  it('shows nothing for a major tick whose children are null', async () => {
    const container = await renderRuler(<Timeline.Ruler>{() => <Timeline.Tick>{null}</Timeline.Tick>}</Timeline.Ruler>);

    expect(ticks(container)[10]?.textContent).toBe('');
  });

  it('shows nothing for a minor tick', async () => {
    const container = await renderRuler(<Timeline.Ruler />);

    expect(ticks(container)[1]?.textContent).toBe('');
  });

  it('has the level of its tick in data-level', async () => {
    const container = await renderRuler(<Timeline.Ruler />);

    expect(
      ticks(container)
        .slice(9, 11)
        .map(tick => tick.dataset.level),
    ).toEqual(['minor', 'major']);
  });

  it('throws outside a Ruler', async () => {
    await expect(
      render(
        <Timeline.Root>
          <Timeline.Tick />
        </Timeline.Root>,
      ),
    ).rejects.toThrow('<Timeline.Tick> must be rendered inside a <Timeline.Ruler>.');
  });
});

describe('Timeline.Ruler on a zoom', () => {
  it('does not render its ticks again when the zoom keeps the times of the ticks', async () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.1 }, overscan: 0 });
    let renders = 0;
    await render(
      <Timeline.Root view={view} style={{ width: 400 }}>
        <Timeline.Ruler>
          {() => {
            renders++;
            return <Timeline.Tick />;
          }}
        </Timeline.Ruler>
        <Timeline.Tracks />
      </Timeline.Root>,
    );
    const before = renders;

    await act(() => view.zoomBy(1.05, 200));

    expect([before, renders]).toEqual([41, 41]);
  });
});
