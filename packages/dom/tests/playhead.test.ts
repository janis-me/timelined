import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { mountRegistered } from './fixtures/mount';

/** The View is 400 px wide. */
function mountPlayhead() {
  const fixture = mountRegistered();
  const playhead = document.createElement('div');
  fixture.root.append(playhead);
  fixture.view.setWidth(400);
  return { ...fixture, playhead, unregister: fixture.dom.playhead(playhead) };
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

// The zoom of the fixture is 0.1 px per time unit, so the time 1000 is at 100 px.
describe('the Playhead element', () => {
  it('is at the px of the current time when it registers', () => {
    const { timeline, dom, root } = mountPlayhead();
    const late = document.createElement('div');
    root.append(late);
    timeline.commands.seek({ time: 1000 });

    dom.playhead(late);

    expect(late.style.transform).toBe('translateX(100px)');
  });

  it('moves to the time of a seek', () => {
    const { timeline, playhead } = mountPlayhead();

    timeline.commands.seek({ time: 1000 });

    expect(playhead.style.transform).toBe('translateX(100px)');
  });

  it('moves against a pan, because its place is measured from the left edge of the Viewport', () => {
    const { timeline, view, playhead } = mountPlayhead();
    timeline.commands.seek({ time: 1000 });

    view.panBy(50);

    expect(playhead.style.transform).toBe('translateX(50px)');
  });

  it('moves with a zoom', () => {
    const { timeline, view, playhead } = mountPlayhead();
    timeline.commands.seek({ time: 1000 });

    view.zoomBy(2);

    expect(playhead.style.transform).toBe('translateX(200px)');
  });

  it('moves in every frame while the Clock is playing', async () => {
    const { timeline, playhead } = mountPlayhead();

    // Three frames are shorter than the tenth of a second after which the time of the state changes.
    timeline.commands.play();
    await frames(3);

    expect(playhead.style.transform).not.toBe('translateX(0px)');
  });

  it('stays where it is after a pause', async () => {
    const { timeline, playhead } = mountPlayhead();
    timeline.commands.play();
    await frames(10);
    timeline.commands.pause();
    const paused = playhead.style.transform;

    await frames(10);

    expect(playhead.style.transform).toBe(paused);
  });

  it('is marked as hidden when its time is after the visible times', () => {
    const { timeline, playhead } = mountPlayhead();

    timeline.commands.seek({ time: 4010 });

    expect(playhead.hasAttribute('data-hidden')).toBe(true);
  });

  it('is marked as hidden when its time is before the visible times', () => {
    const { timeline, playhead } = mountPlayhead();

    timeline.commands.seek({ time: -10 });

    expect(playhead.hasAttribute('data-hidden')).toBe(true);
  });

  it('is not marked as hidden at the end of the visible times', () => {
    const { timeline, playhead } = mountPlayhead();

    timeline.commands.seek({ time: 4000 });

    expect(playhead.hasAttribute('data-hidden')).toBe(false);
  });

  it('stays where it is after its cleanup ran', () => {
    const { timeline, playhead, unregister } = mountPlayhead();

    unregister();
    timeline.commands.seek({ time: 1000 });

    expect(playhead.style.transform).toBe('translateX(0px)');
  });

  it('stays where it is after the cleanup of the root ran', () => {
    const { timeline, dom, root, playhead } = mountPlayhead();
    const stop = dom.root(root);

    stop();
    timeline.commands.seek({ time: 1000 });

    expect(playhead.style.transform).toBe('translateX(0px)');
  });
});

describe('the Playhead element after the cleanup of the root ran while the Clock was playing', () => {
  it('stays where it is', async () => {
    const { timeline, dom, root, playhead } = mountPlayhead();
    const stop = dom.root(root);
    timeline.commands.play();
    await frames(3);

    stop();
    const stopped = playhead.style.transform;
    await frames(10);

    expect(playhead.style.transform).toBe(stopped);
  });
});

describe('a native click on the Ruler', () => {
  function mountRuler() {
    const fixture = mountRegistered();
    const ruler = document.createElement('div');
    ruler.style.cssText = 'width: 400px; height: 20px';
    fixture.root.prepend(ruler);
    fixture.dom.ruler(ruler);
    return { ...fixture, ruler };
  }

  it('moves the Clock to the time under the pointer', async () => {
    const { timeline, ruler } = mountRuler();

    await userEvent.click(ruler, { position: { x: 100, y: 5 } });

    expect(timeline.now()).toBe(1000);
  });

  it('leaves the Selection as it is', async () => {
    const { timeline, ruler } = mountRuler();
    timeline.commands.select({ ids: ['a'] });

    await userEvent.click(ruler, { position: { x: 100, y: 5 } });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });

  it('on a control of the app inside the Ruler is left to the control', async () => {
    const { timeline, ruler } = mountRuler();
    const button = document.createElement('button');
    button.textContent = 'Loop';
    ruler.append(button);

    await userEvent.click(button);

    expect(timeline.now()).toBe(0);
  });

  it('changes nothing after the cleanup of the Ruler ran', async () => {
    const { timeline, dom, ruler } = mountRuler();
    const unregister = dom.ruler(ruler);

    unregister();
    await userEvent.click(ruler, { position: { x: 100, y: 5 } });

    expect(timeline.now()).toBe(0);
  });
});
