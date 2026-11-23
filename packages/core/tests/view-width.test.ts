import { createTimeline, createView } from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

describe('the width of a View', () => {
  it('is 0 before it is set', () => {
    const view = createView(createTimeline());

    expect(view.state.width.get()).toBe(0);
  });

  it('is the px that setWidth got', () => {
    const view = createView(createTimeline());

    view.setWidth(400);

    expect(view.state.width.get()).toBe(400);
  });

  it('does not notify when it is set to the px it has', () => {
    const view = createView(createTimeline());
    view.setWidth(400);
    const listener = vi.fn();
    view.state.width.subscribe(listener);

    view.setWidth(400);

    expect(listener).not.toHaveBeenCalled();
  });
});
