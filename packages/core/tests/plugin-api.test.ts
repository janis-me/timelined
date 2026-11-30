import {
  type AnyItem,
  constrain,
  createTimeline,
  createView,
  editorPreset,
  itemsTaking,
  type Plugin,
  type SelectionCommands,
  selectionPlugin,
  type TimelineInstance,
  writeChange,
} from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';
import type { PresetOptions } from './fixtures/options';
import { showChange } from './fixtures/preview';

/** `a` and `b` on one Track, `a` selected. */
function setup({ plugins = editorPreset(), ...options }: PresetOptions = {}) {
  return createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 100 },
      { id: 'b', start: 200, duration: 100 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
    ...options,
    plugins,
  });
}

describe('setSelection', () => {
  it('sets the Selection and keeps the Preview, which is about its own Items', () => {
    const timeline = setup();
    showChange(timeline, { kind: 'move', delta: 10, trackDelta: 0 });

    timeline.setSelection({ kind: 'item', ids: ['b'] });

    expect([timeline.state.selection.get(), timeline.state.preview.get()?.items.get('a')?.start]).toEqual([
      { kind: 'item', ids: ['b'] },
      10,
    ]);
  });

  it('keeps an id that is no Item yet, as of an Item the owner of controlled Items has not passed back', () => {
    const timeline = setup();

    timeline.setSelection({ kind: 'item', ids: ['new'] });

    expect(timeline.state.selection.get().ids).toEqual(['new']);
  });

  it('keeps the Selection object when the ids are the same', () => {
    const timeline = setup();
    const before = timeline.state.selection.get();

    timeline.setSelection({ kind: 'item', ids: ['a'] });

    expect(timeline.state.selection.get()).toBe(before);
  });
});

describe('setFocus', () => {
  it('moves the Focus to an Item, and null takes it away', () => {
    const timeline = setup();

    timeline.setFocus('b');
    const focused = timeline.state.focus.get();
    timeline.setFocus(null);

    expect([focused, timeline.state.focus.get()]).toEqual([{ kind: 'item', id: 'b' }, null]);
  });

  it('throws for an Item that does not exist', () => {
    expect(() => setup().setFocus('missing')).toThrow(expect.objectContaining({ code: 'unknown-item' }));
  });
});

describe('announce', () => {
  it('emits the text of a message, from the messages option when it has one', () => {
    const timeline = setup({ messages: { limit: () => 'End' } });
    const announced = vi.fn();
    timeline.on('announce', announced);

    timeline.announce('limit', undefined);

    expect(announced).toHaveBeenCalledWith({ message: 'End' });
  });

  it('emits nothing for a message that gives an empty text', () => {
    const timeline = setup({ messages: { limit: () => '' } });
    const announced = vi.fn();
    timeline.on('announce', announced);

    timeline.announce('limit', undefined);

    expect(announced).not.toHaveBeenCalled();
  });
});

describe('the clock of a Timeline', () => {
  it('is the Clock that it plays with', () => {
    const timeline = setup();

    timeline.clock.seek(2);

    expect(timeline.state.time.get()).toBe(2000);
  });
});

describe('itemsTaking, constrain and writeChange', () => {
  it('make a change to the selected Items at once, after the Constraints', () => {
    const timeline = setup();
    const change = { kind: 'resize', edge: 'end', delta: -500 } as const;
    const items = itemsTaking(timeline, change);
    const next = constrain(timeline, { ...change, items });

    const transaction = next && timeline.transact(writeChange(timeline, ['a'], next));

    // The duration Constraint keeps each Item at least 1 long.
    expect([transaction && Object.keys(transaction.items.updated), timeline.getItem('a')?.duration]).toEqual([
      ['a'],
      1,
    ]);
  });

  it('make a Transaction that a hook can stop, which leaves a Preview of the Items in place', () => {
    const timeline = setup();
    timeline.use({ name: 'stop', beforeCommit: tx => tx.abort() });
    showChange(timeline, { kind: 'move', delta: 10, trackDelta: 0 });

    const transaction = timeline.transact(writeChange(timeline, ['a'], { kind: 'move', delta: 50, trackDelta: 0 }));

    expect([transaction, timeline.state.preview.get()?.ids, timeline.getItem('a')?.start]).toEqual([null, ['a'], 0]);
  });

  it('find no Item to change without a Selection', () => {
    const timeline = setup({ defaultSelection: { kind: 'item', ids: [] } });

    expect(itemsTaking(timeline, { kind: 'move', delta: 10, trackDelta: 0 })).toEqual([]);
  });
});

describe('a Plugin in the place of a default one', () => {
  it('has the same power through the public API, so its click handler selects with its own select Command', () => {
    const selected: string[][] = [];
    const selection: Plugin<AnyItem, Pick<SelectionCommands, 'select'>> = {
      name: 'selection',
      commands: {
        select: {
          run(context, { ids }) {
            selected.push([...ids]);
            context.timeline.setSelection({ kind: 'item', ids });
          },
        },
      },
      pointerHandlers: [
        {
          click: ({ target }, context) =>
            target.kind === 'item' &&
            context.timeline.run({ command: 'select', args: { ids: [target.id] } }, context.view),
        },
      ],
    };
    const timeline = createTimeline({
      defaultItems: [{ id: 'b', start: 200, duration: 100 }],
      plugins: editorPreset({ selection }),
    });
    const view = createView(timeline, { defaultViewport: { zoom: 1 } });
    view.setWidth(1000);

    view.input({ type: 'click', target: { kind: 'item', id: 'b' }, x: 0 });

    expect([selected, timeline.state.selection.get().ids]).toEqual([[['b']], ['b']]);
  });
});

describe('editorPreset', () => {
  it('gives selection, focus, editing, grab, playback and snapping, in this order', () => {
    expect(editorPreset().map(plugin => plugin.name)).toEqual([
      'selection',
      'focus',
      'editing',
      'grab',
      'playback',
      'snapping',
    ]);
  });

  it('leaves out a Plugin whose slot is false, with its Commands', () => {
    const timeline = setup({ plugins: editorPreset({ playback: false }) });

    expect([timeline.state.config.get().plugins.map(plugin => plugin.name), 'play' in timeline.commands]).toEqual([
      ['selection', 'focus', 'editing', 'grab', 'snapping'],
      false,
    ]);
  });

  it('puts a Plugin given for a slot in the place of the one of the library', () => {
    const own: Plugin = { name: 'own' };

    expect(editorPreset({ focus: own }).map(plugin => plugin.name)).toEqual([
      'selection',
      'own',
      'editing',
      'grab',
      'playback',
      'snapping',
    ]);
  });

  it('makes new Plugin objects on each call', () => {
    const [first] = editorPreset();
    const [second] = editorPreset();

    expect(first === second).toBe(false);
  });
});

describe('one list of editorPreset on two Timelines', () => {
  /** Two Timelines with the same Plugin objects, `a` selected and with the Focus on both. */
  function twoTimelines() {
    const plugins = editorPreset();
    const [first, second] = [setup({ plugins }), setup({ plugins })];
    for (const timeline of [first, second]) {
      timeline.commands.focus({ id: 'a' });
    }
    return { first, second };
  }

  it('keeps the anchor of a range apart for each Timeline', () => {
    const { first, second } = twoTimelines();
    first.commands.select({ ids: ['a'] });
    second.commands.select({ ids: ['b'] });

    first.commands.selectRange({ to: 'b' });

    expect([first.state.selection.get().ids, second.state.selection.get().ids]).toEqual([['a', 'b'], ['b']]);
  });

  it('keeps a grab apart for each Timeline', () => {
    const { first, second } = twoTimelines();
    first.commands.grab({});
    first.commands.grabStep({ direction: 'later' });
    second.commands.grab({});

    first.commands.drop();

    expect([first.getItem('a')?.start, second.state.preview.get()?.ids]).toEqual([1, ['a']]);
  });

  it('keeps a drag apart for each Timeline', () => {
    const { first, second } = twoTimelines();
    const viewOf = (timeline: TimelineInstance) => {
      const view = createView(timeline, { defaultViewport: { zoom: 1 }, snap: false });
      view.setWidth(1000);
      return view;
    };
    const [firstView, secondView] = [viewOf(first), viewOf(second)];
    firstView.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 0, trackIndex: 0 });
    secondView.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 0, trackIndex: 0 });

    firstView.input({ type: 'dragMove', x: 10, trackIndex: 0 });
    firstView.input({ type: 'dragEnd', cancelled: false });

    expect([first.getItem('a')?.start, second.state.preview.get()?.ids]).toEqual([10, ['a']]);
  });
});

describe('focusNext with a select Command of the app', () => {
  it('selects the next Item with that Command', () => {
    const select = vi.fn();
    const timeline = setup({
      plugins: [...editorPreset({ selection: false }), { name: 'app', commands: { select: { run: select } } }],
    });
    timeline.commands.focus({ id: 'a' });

    timeline.commands.focusNext({ direction: 'next' });

    expect(select).toHaveBeenCalledWith({ timeline, view: null }, { ids: ['b'] });
  });
});

describe('selectionPlugin', () => {
  it('selects the range that its range function gives', () => {
    const selection = selectionPlugin({ range: ({ from, to }) => [`${from.id}-${to.id}`, to.id] });
    const timeline = setup({
      plugins: editorPreset({ selection }),
    });
    timeline.commands.select({ ids: ['a'] });

    timeline.commands.selectRange({ to: 'b' });

    expect(timeline.state.selection.get().ids).toEqual(['a-b', 'b']);
  });
});
