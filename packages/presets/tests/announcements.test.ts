import { createTimeline, frames } from '@timelined/core';
import { editingPlugin, grabPlugin } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';
import type { PresetOptions } from './fixtures/options';
import { showChange } from './fixtures/preview';

/**
 * Frames at 30 per second. Two Tracks; `a` ("Interview") is on the first from 30 to 60, selected and with the Focus,
 * `b` on the second.
 */
function setup({ plugins = editorPreset(), ...options }: PresetOptions = {}) {
  const timeline = createTimeline({
    timeModel: frames({ fps: 30 }),
    defaultTracks: [{ id: 't1' }, { id: 't2' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 30, duration: 30, label: 'Interview' },
      { id: 'b', trackId: 't2', start: 300, duration: 30 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
    ...options,
    plugins,
  });
  timeline.commands.focus({ id: 'a' });
  const messages: string[] = [];
  timeline.on('announce', ({ message }) => messages.push(message));
  return { timeline, messages };
}

describe('the times in announcements', () => {
  it('are whole times of the TimeModel, also for an Item at a time with a fraction', () => {
    const timeline = createTimeline({
      plugins: editorPreset(),
      defaultItems: [{ id: 'a', start: 130.25, duration: 100 }],
      defaultSelection: { kind: 'item', ids: ['a'] },
    });
    timeline.commands.focus({ id: 'a' });
    const messages: string[] = [];
    timeline.on('announce', ({ message }) => messages.push(message));
    timeline.commands.grab({});

    timeline.commands.cancelGrab();

    expect(messages.at(-1)).toMatch(/at 0:00\.130\.$/);
  });
});

describe('the announcements of a grab', () => {
  it('say what was grabbed, and the keys to go on', () => {
    const { timeline, messages } = setup();

    timeline.commands.grab({});

    expect(messages).toEqual([
      'Grabbed Interview. Arrow keys move it, [ and ] pick an edge, Enter drops, Escape cancels.',
    ]);
  });

  it('count the other Items of the Selection', () => {
    const { timeline, messages } = setup({ defaultSelection: { kind: 'item', ids: ['a', 'b'] } });

    timeline.commands.grab({});

    expect(messages[0]).toMatch(/^Grabbed Interview and 1 more\./);
  });

  it('use the id of an Item without a label', () => {
    const { timeline, messages } = setup();
    timeline.commands.focus({ id: 'b' });

    timeline.commands.grab({});

    expect(messages[0]).toMatch(/^Grabbed b\./);
  });

  it('say which part is grabbed when another part is picked', () => {
    const { timeline, messages } = setup();
    timeline.commands.grab({});

    timeline.commands.grab({ part: 'end' });

    expect(messages.at(-1)).toBe('End edge, at 0:00:02:00.');
  });

  it('say the new time after each step, in the format of the TimeModel', () => {
    const { timeline, messages } = setup();
    timeline.commands.grab({});

    timeline.commands.grabStep({ direction: 'later', large: true });

    expect(messages.at(-1)).toBe('Start 0:00:01:10.');
  });

  it('say the Track after a step to another Track', () => {
    const { timeline, messages } = setup();
    timeline.commands.grab({});

    timeline.commands.grabStep({ direction: 'down' });

    expect(messages.at(-1)).toBe('Start 0:00:01:00, Track 2.');
  });

  it('say once that a step cannot go further, until a step succeeds again', () => {
    const { timeline, messages } = setup();
    timeline.commands.grab({});

    timeline.commands.grabStep({ direction: 'up' });
    timeline.commands.grabStep({ direction: 'up' });

    expect(messages.slice(1)).toEqual(['Cannot go further.']);
  });

  it('say that the grab was dropped', () => {
    const { timeline, messages } = setup();
    timeline.commands.grab({});

    timeline.commands.drop();

    expect(messages.at(-1)).toBe('Dropped.');
  });

  it('say that the grab was cancelled', () => {
    const { timeline, messages } = setup();
    timeline.commands.grab({});

    timeline.commands.cancelGrab();

    expect(messages.at(-1)).toBe('Cancelled, back at 0:00:01:00.');
  });

  it('say that the grab was cancelled when its Preview ends otherwise, as the DOM package ends it on Tab', () => {
    const { timeline, messages } = setup();
    timeline.mount();
    timeline.commands.grab({});
    timeline.commands.grabStep({ direction: 'later' });

    timeline.setPreview(null);

    expect(messages.at(-1)).toBe('Cancelled, back at 0:00:01:00.');
  });

  it('say no cancel when code commits the Preview of the grab', () => {
    const { timeline, messages } = setup();
    timeline.mount();
    timeline.commands.grab({});
    timeline.commands.grabStep({ direction: 'later' });
    const before = messages.length;

    timeline.commitPreview();

    expect(messages.slice(before)).toEqual([]);
  });

  it('say a drop, a cancel and a step of a mounted Timeline once', () => {
    const { timeline, messages } = setup({
      plugins: editorPreset({
        grab: grabPlugin({ messages: { step: () => 'step', drop: () => 'drop', cancel: () => 'cancel' } }),
      }),
    });
    timeline.mount();
    timeline.commands.grab({});

    timeline.commands.grabStep({ direction: 'later' });
    timeline.commands.drop();
    timeline.commands.grab({});
    timeline.commands.cancelGrab();

    expect(messages.filter(message => message !== messages[0])).toEqual(['step', 'drop', 'cancel']);
  });

  it('say no cancel when a Transaction removes the grabbed Item', () => {
    const { timeline, messages } = setup();
    timeline.mount();
    timeline.commands.grab({});
    const before = messages.length;

    timeline.transact(tx => tx.removeItem('a'));

    expect([timeline.state.preview.get(), messages.slice(before)]).toEqual([null, []]);
  });

  it('say no grab when a listener of the Preview ends it at once', () => {
    const { timeline, messages } = setup();
    timeline.state.preview.subscribe(preview => {
      if (preview) {
        timeline.setPreview(null);
      }
    });

    expect([timeline.commands.grab({}), messages]).toEqual([true, []]);
  });

  it('say no step when a listener of the Preview ends it at once', () => {
    const { timeline, messages } = setup();
    timeline.commands.grab({});
    const before = messages.length;
    timeline.state.preview.subscribe(preview => {
      if (preview) {
        timeline.setPreview(null);
      }
    });

    timeline.commands.grabStep({ direction: 'later' });

    expect([timeline.state.preview.get(), messages.slice(before)]).toEqual([null, []]);
  });

  it('say nothing when a Preview that is not a grab is cancelled', () => {
    const { timeline, messages } = setup();
    showChange(timeline, { kind: 'move', delta: 5, trackDelta: 0 });

    timeline.commands.cancel();

    expect(messages).toEqual([]);
  });
});

describe('the announcements of a nudge', () => {
  it('say the new time', () => {
    const { timeline, messages } = setup();

    timeline.commands.nudge({ direction: 'later', large: true });

    expect(messages).toEqual(['Start 0:00:01:10.']);
  });

  it('say that it cannot go further when the Constraints stop it', () => {
    const { timeline, messages } = setup({ lists: { constraints: [{ key: 'frozen', apply: () => null }] } });

    timeline.commands.nudge({ direction: 'later' });

    expect(messages).toEqual(['Cannot go further.']);
  });
});

describe('the messages option of the grab Plugin', () => {
  it('replaces the texts it names, for example in another language', () => {
    const { timeline, messages } = setup({
      plugins: editorPreset({
        grab: grabPlugin({ messages: { grab: ({ name }) => `${name} gegriffen.`, drop: () => 'Abgelegt.' } }),
      }),
    });

    timeline.commands.grab({});
    timeline.commands.grabStep({ direction: 'later' });
    timeline.commands.drop();

    expect(messages).toEqual(['Interview gegriffen.', 'Start 0:00:01:01.', 'Abgelegt.']);
  });

  it('gets the Items, the part, the time and the Track index for a step', () => {
    const steps: unknown[] = [];
    const { timeline } = setup({
      plugins: editorPreset({
        grab: grabPlugin({
          messages: {
            step: context => {
              steps.push(context);
              return '';
            },
          },
        }),
      }),
    });
    timeline.commands.grab({ part: 'end' });

    timeline.commands.grabStep({ direction: 'later' });

    expect(steps).toEqual([
      {
        items: [timeline.getItem('a')],
        part: 'end',
        time: 61,
        formatted: '0:00:02:01',
        trackIndex: 0,
        trackChanged: false,
      },
    ]);
  });

  it('says nothing for a text that is empty', () => {
    const { timeline, messages } = setup({
      plugins: editorPreset({ grab: grabPlugin({ messages: { grab: () => '' } }) }),
    });

    timeline.commands.grab({});

    expect(messages).toEqual([]);
  });
});

describe('the messages option of the editing Plugin', () => {
  it('replaces the texts of a nudge', () => {
    const { timeline, messages } = setup({
      plugins: editorPreset({
        editing: editingPlugin({ messages: { step: ({ formatted }) => `Jetzt ${formatted}.` } }),
      }),
    });

    timeline.commands.nudge({ direction: 'later', large: true });

    expect(messages).toEqual(['Jetzt 0:00:01:10.']);
  });

  it('replaces the text of a nudge that the Constraints stop', () => {
    const { timeline, messages } = setup({
      lists: { constraints: [{ key: 'frozen', apply: () => null }] },
      plugins: editorPreset({ editing: editingPlugin({ messages: { limit: () => 'Geht nicht weiter.' } }) }),
    });

    timeline.commands.nudge({ direction: 'later' });

    expect(messages).toEqual(['Geht nicht weiter.']);
  });
});
