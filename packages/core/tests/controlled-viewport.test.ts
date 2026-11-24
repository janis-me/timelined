import { createTimeline, createView, type Viewport } from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

const controlled = { start: 500, zoom: 0.125 };

describe('a controlled Viewport', () => {
  it('is the Viewport of the View', () => {
    const view = createView(createTimeline(), { viewport: controlled });

    expect(view.state.viewport.get()).toBe(controlled);
  });

  it('stays as it is after a pan', () => {
    const view = createView(createTimeline(), { viewport: controlled });

    view.panBy(100);

    expect(view.state.viewport.get()).toBe(controlled);
  });

  it('is reported to onViewportChange as it would be after the pan', () => {
    const onViewportChange = vi.fn<(viewport: Viewport) => void>();
    const view = createView(createTimeline(), { viewport: controlled, onViewportChange });

    view.panBy(100);

    expect(onViewportChange).toHaveBeenCalledExactlyOnceWith({ start: 1300, zoom: 0.125 });
  });

  it('is reported to onViewportChange as it would be after the zoom', () => {
    const onViewportChange = vi.fn<(viewport: Viewport) => void>();
    const view = createView(createTimeline(), { viewport: controlled, onViewportChange });

    view.zoomBy(2);

    expect(onViewportChange).toHaveBeenCalledExactlyOnceWith({ start: 500, zoom: 0.25 });
  });

  it('changes when the owner passes the next one with setOptions', () => {
    const view = createView(createTimeline(), { viewport: controlled });
    const next = { start: 1300, zoom: 0.125 };

    view.setOptions({ viewport: next });

    expect(view.state.viewport.get()).toBe(next);
  });

  it('does not notify when the owner passes one with the same start and zoom', () => {
    const view = createView(createTimeline(), { viewport: controlled });
    const listener = vi.fn();
    view.state.viewport.subscribe(listener);

    view.setOptions({ viewport: { ...controlled } });

    expect(listener).not.toHaveBeenCalled();
  });

  it('is reported with an earlier change that the owner did not answer yet', () => {
    const onViewportChange = vi.fn<(viewport: Viewport) => void>();
    const view = createView(createTimeline(), { viewport: controlled, onViewportChange });

    view.panBy(100);
    view.zoomBy(2);

    expect(onViewportChange).toHaveBeenLastCalledWith({ start: 1300, zoom: 0.25 });
  });

  it('is reported without an earlier change that the owner answered with the same Viewport', () => {
    const onViewportChange = vi.fn<(viewport: Viewport) => void>();
    const view = createView(createTimeline(), { viewport: controlled, onViewportChange });

    view.panBy(100);
    view.setOptions({ viewport: controlled });
    view.zoomBy(2);

    expect(onViewportChange).toHaveBeenLastCalledWith({ start: 500, zoom: 0.25 });
  });

  it('is reported without an earlier change that the owner left unanswered, once the code that made it is done', async () => {
    const onViewportChange = vi.fn<(viewport: Viewport) => void>();
    const view = createView(createTimeline(), { viewport: controlled, onViewportChange });

    view.panBy(100);
    await Promise.resolve();
    view.zoomBy(2);

    expect(onViewportChange).toHaveBeenLastCalledWith({ start: 500, zoom: 0.25 });
  });

  it('becomes uncontrolled when the option is set to undefined, and keeps its value', () => {
    const view = createView(createTimeline(), { viewport: controlled });

    view.setOptions({ viewport: undefined });
    view.panBy(100);

    expect(view.state.viewport.get()).toEqual({ start: 1300, zoom: 0.125 });
  });
});

describe('an uncontrolled Viewport', () => {
  it('is reported to onViewportChange after it changed', () => {
    const onViewportChange = vi.fn<(viewport: Viewport) => void>();
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 }, onViewportChange });

    view.panBy(100);

    expect(onViewportChange).toHaveBeenCalledExactlyOnceWith(view.state.viewport.get());
  });

  it('is not reported when a zoom at the limit changes nothing', () => {
    const onViewportChange = vi.fn<(viewport: Viewport) => void>();
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 }, maxZoom: 0.125, onViewportChange });

    view.zoomBy(2);

    expect(onViewportChange).not.toHaveBeenCalled();
  });
});

describe('onViewportChange set with setOptions', () => {
  it('replaces the one before', () => {
    const first = vi.fn<(viewport: Viewport) => void>();
    const second = vi.fn<(viewport: Viewport) => void>();
    const view = createView(createTimeline(), { onViewportChange: first });

    view.setOptions({ onViewportChange: second });
    view.panBy(100);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});

describe('the zoom limits set with setOptions', () => {
  it('limit the next zoom', () => {
    const view = createView(createTimeline(), { defaultViewport: { zoom: 0.125 } });

    view.setOptions({ maxZoom: 0.15625 });
    view.zoomBy(2);

    expect(view.state.viewport.get().zoom).toBe(0.15625);
  });
});
