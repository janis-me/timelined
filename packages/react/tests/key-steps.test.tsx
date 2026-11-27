import { Timeline, type View } from '@timelined/react';
import { describe, expect, it } from 'vitest';
import { ExposeView } from './fixtures/components';
import { render } from './fixtures/render';

describe('the step options of Timeline.Root', () => {
  it('reach its View', async () => {
    let view: View | undefined;
    await render(
      <Timeline.Provider>
        <Timeline.Root step={5} largeStep={50}>
          <ExposeView onView={found => (view = found)} />
        </Timeline.Root>
      </Timeline.Provider>,
    );

    expect([view?.stepFrom(7, 'later'), view?.stepFrom(7, 'later', true)]).toEqual([12, 57]);
  });
});
