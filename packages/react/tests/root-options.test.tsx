import { Timeline, type View } from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { ExposeView, WithState } from './fixtures/components';
import { render } from './fixtures/render';

type RootOptions = { snap?: boolean; snapPx?: number };

/** `a` from 0 to 100 and `b` from 500 to 600, at 1 px per time unit. `a` is selected. */
async function renderRoot(initial: RootOptions) {
  let view: View | undefined;
  let setProps: (props: RootOptions) => void = () => undefined;
  const plugins = editorPreset();
  const container = await render(
    <WithState initial={initial} onSet={set => (setProps = set)}>
      {props => (
        <Timeline.Provider
          defaultItems={[
            { id: 'a', start: 0, duration: 100 },
            { id: 'b', start: 500, duration: 100 },
          ]}
          defaultSelection={{ kind: 'item', ids: ['a'] }}
          plugins={plugins}
        >
          <Timeline.Root style={{ width: 1000 }} defaultViewport={{ zoom: 1 }} {...props}>
            <ExposeView onView={found => (view = found)} />
          </Timeline.Root>
        </Timeline.Provider>
      )}
    </WithState>,
  );
  const rerender = (props: RootOptions) => act(() => setProps(props));
  return { container, view: view as View, rerender };
}

/** Where the Preview has the start of `a` after a drag that brings its end 12 px before the start of `b`. */
function dragNearB(view: View): number | undefined {
  view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 50, trackIndex: 0 });
  view.input({ type: 'dragMove', x: 438, trackIndex: 0 });
  return view.timeline.state.preview.get()?.items.get('a')?.start;
}

describe('the snapping options of Timeline.Root', () => {
  it('reach its View: snapPx widens the reach', async () => {
    const { view } = await renderRoot({ snapPx: 16 });

    expect(dragNearB(view)).toBe(400);
  });

  it('reach its View: snap turns snapping off', async () => {
    const { view } = await renderRoot({ snap: false, snapPx: 16 });

    expect(dragNearB(view)).toBe(388);
  });

  it('go back to the default of the View when they are removed', async () => {
    const { view, rerender } = await renderRoot({ snap: false, snapPx: 16 });

    await rerender({ snapPx: 16 });

    expect(dragNearB(view)).toBe(400);
  });

  it('do not end up as attributes of the element', async () => {
    const { container } = await renderRoot({ snap: false, snapPx: 16 });
    const root = container.querySelector('[data-timelined="root"]');

    expect([root?.hasAttribute('snap'), root?.hasAttribute('snappx')]).toEqual([false, false]);
  });
});
