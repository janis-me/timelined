import { createTimeline } from '@timelined/core';
import { followTime } from '@timelined/dom';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';

function mountTime() {
  const timeline = createTimeline({ plugins: editorPreset() });
  const element = document.createElement('span');
  document.body.replaceChildren(element);
  return { timeline, element, stop: followTime(timeline, element) };
}

function frames(count: number): Promise<void> {
  return new Promise(resolve => {
    const next = (left: number): void => {
      if (left === 0) {
        resolve();
      } else {
        requestAnimationFrame(() => next(left - 1));
      }
    };
    next(count);
  });
}

describe('an element that follows the time', () => {
  it('shows the current time in the format of the TimeModel from the start', () => {
    const { element } = mountTime();

    expect(element.textContent).toBe('0:00.000');
  });

  it('shows the time of a seek', () => {
    const { timeline, element } = mountTime();

    timeline.commands.seek({ time: 1500 });

    expect(element.textContent).toBe('0:01.500');
  });

  it('is written in the next frame while the Clock is playing, without a change of the time state', async () => {
    // A Clock that is playing and whose time the test sets, without telling anyone.
    let seconds = 0;
    const nothing = vi.fn();
    const clock = {
      now: () => seconds,
      playing: true,
      play: nothing,
      pause: nothing,
      seek: nothing,
      subscribe: () => nothing,
    };
    const timeline = createTimeline({ plugins: editorPreset(), clock });
    const element = document.createElement('span');
    followTime(timeline, element);

    seconds = 0.05;
    await frames(1);

    expect(element.textContent).toBe('0:00.050');
  });

  it('stays at the time of the pause after the Clock paused', async () => {
    const { timeline, element } = mountTime();
    timeline.commands.play();
    await frames(2);
    timeline.commands.pause();
    const paused = element.textContent;

    await frames(3);

    expect(element.textContent).toBe(paused);
  });

  it('keeps its text after its cleanup ran', () => {
    const { timeline, element, stop } = mountTime();

    stop();
    timeline.commands.seek({ time: 1500 });

    expect(element.textContent).toBe('0:00.000');
  });
});
