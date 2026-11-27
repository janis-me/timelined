import { describe, expect, it } from 'vitest';
import { Clips } from './fixtures/components';
import { render } from './fixtures/render';

describe('Timeline.SnapGuide', () => {
  it('renders an element hidden from assistive technology, marked as hidden while no drag snaps', async () => {
    const container = await render(<Clips items={[{ id: 'a', start: 0, duration: 1000 }]} snapGuide />);

    const guide = container.querySelector('[data-timelined="snap-guide"]');
    expect([guide?.getAttribute('aria-hidden'), guide?.hasAttribute('data-hidden')]).toEqual(['true', true]);
  });
});
