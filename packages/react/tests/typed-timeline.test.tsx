import { createTimeline, type Item, type Plugin, Timeline, type TimelineInstance } from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { render } from './fixtures/render';
import {
  AnyItemProbe,
  type ClipItem,
  ClipItemProbe,
  ClipSource,
  type ClipTimeline,
  ClipTimelineProbe,
  TimelineProbe,
} from './fixtures/typed';

const plugins = editorPreset();
const clips: ClipItem[] = [{ id: 'a', start: 0, duration: 1000, source: 'intro.mp4' }];

function rootOf(container: HTMLElement): Element | null {
  return container.querySelector('[data-timelined="root"]');
}

describe('useTimeline', () => {
  it('returns the Timeline as the type that the caller names', async () => {
    const timeline = createTimeline({ defaultItems: clips, plugins });
    let seen: ClipTimeline | undefined;

    await render(
      <Timeline.Provider timeline={timeline}>
        <ClipTimelineProbe onTimeline={found => (seen = found)} />
      </Timeline.Provider>,
    );

    expect(seen).toBe(timeline);
  });

  it('returns a Timeline without Commands when the caller names no type', async () => {
    const timeline = createTimeline();
    let seen: TimelineInstance | undefined;

    await render(
      <Timeline.Provider timeline={timeline}>
        <TimelineProbe onTimeline={found => (seen = found)} />
      </Timeline.Provider>,
    );

    expect(seen).toBe(timeline);
  });
});

describe('useItem, usePreviewItem and useItems', () => {
  it('return the Item type that the caller names', async () => {
    let seen: (ClipItem | undefined)[] = [];

    await render(
      <Timeline.Provider defaultItems={clips}>
        <ClipItemProbe onItems={found => (seen = found)} />
      </Timeline.Provider>,
    );

    expect(seen).toEqual([clips[0], clips[0], clips[0]]);
  });

  it('return an Item when the caller names no Item type', async () => {
    let seen: Item | undefined;

    await render(
      <Timeline.Provider defaultItems={clips}>
        <AnyItemProbe onItem={found => (seen = found)} />
      </Timeline.Provider>,
    );

    expect(seen).toBe(clips[0]);
  });
});

describe('the timeline prop', () => {
  it('takes a Timeline with an Item type and the Commands of its Plugins, in a Provider and in a Root', async () => {
    const timeline: ClipTimeline = createTimeline({ defaultItems: clips, plugins });

    const container = await render(
      <Timeline.Provider timeline={timeline}>
        <Timeline.Root timeline={timeline} />
      </Timeline.Provider>,
    );

    expect(rootOf(container)).not.toBeNull();
  });
});

describe('a Provider that creates its Timeline from options', () => {
  it('takes Bindings of the Commands of its Plugins', async () => {
    const container = await render(
      <Timeline.Provider
        defaultItems={clips}
        plugins={plugins}
        bindings={[{ key: 'Escape', command: 'select', args: { ids: [] } }]}
      >
        <Timeline.Root />
      </Timeline.Provider>,
    );

    expect(rootOf(container)).not.toBeNull();
  });

  it('types its callbacks with the Item type of its Items', async () => {
    const container = await render(
      <Timeline.Provider defaultItems={clips} onItemsChange={items => expectTypeOf(items).toEqualTypeOf<ClipItem[]>()}>
        <Timeline.Root />
      </Timeline.Provider>,
    );

    expect(rootOf(container)).not.toBeNull();
  });

  it('does not compile with a Binding of a Command that no Plugin of its list brings', async () => {
    const container = await render(
      <Timeline.Provider
        plugins={plugins}
        bindings={[
          // @ts-expect-error no Plugin of the list brings cut
          { key: 'c', command: 'cut' },
        ]}
      >
        <Timeline.Root />
      </Timeline.Provider>,
    );

    expect(rootOf(container)).not.toBeNull();
  });

  it('does not compile with a list of Plugins that bring one Command with other arguments', async () => {
    const select: Plugin<Item, { select: { id: string } }> = {
      name: 'own',
      commands: { select: { run: () => true } },
    };
    const clashing = [...plugins, select];

    const container = await render(
      // @ts-expect-error the selection Plugin of the preset brings select with { ids }
      <Timeline.Provider plugins={clashing}>
        <Timeline.Root />
      </Timeline.Provider>,
    );

    expect(rootOf(container)).not.toBeNull();
  });
});

describe('itemComponents', () => {
  it('takes a component typed with the Item type of the app, without a cast', async () => {
    const timeline = createTimeline({ defaultItems: clips, plugins });

    const container = await render(
      <Timeline.Provider timeline={timeline}>
        <Timeline.Root itemComponents={{ default: ClipSource }}>
          <Timeline.Tracks>
            {() => (
              <Timeline.Track>
                <Timeline.TrackLane />
              </Timeline.Track>
            )}
          </Timeline.Tracks>
        </Timeline.Root>
      </Timeline.Provider>,
    );

    expect(container.querySelector('[data-timelined="item"]')?.textContent).toBe('intro.mp4');
  });
});
