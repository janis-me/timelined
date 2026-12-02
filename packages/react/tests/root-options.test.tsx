import { Timeline, type View } from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { ExposeView, WithState } from './fixtures/components';
import { render } from './fixtures/render';

type RootOptions = { step?: number; largeStep?: number };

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

/** The time one key step after 0 in the View, and one large step. */
const steps = (view: View): number[] => [view.stepFrom(0, 'later', false), view.stepFrom(0, 'later', true)];

describe('the View options of Timeline.Root', () => {
  it('reach its View', async () => {
    const { view } = await renderRoot({ step: 250, largeStep: 1000 });

    expect(steps(view)).toEqual([250, 1000]);
  });

  it('go back to the default of the View when they are removed', async () => {
    const { view, rerender } = await renderRoot({});
    const defaults = steps(view);
    await rerender({ step: 250, largeStep: 1000 });

    await rerender({});

    expect(steps(view)).toEqual(defaults);
  });

  it('do not end up as attributes of the element', async () => {
    const { container } = await renderRoot({ step: 250, largeStep: 1000 });
    const root = container.querySelector('[data-timelined="root"]');

    expect([root?.hasAttribute('step'), root?.hasAttribute('largestep')]).toEqual([false, false]);
  });
});
