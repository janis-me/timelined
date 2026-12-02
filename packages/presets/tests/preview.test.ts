import {
  type AnyItem,
  type BeforeCommitContext,
  createTimeline,
  createView,
  type Plugin,
  type Transaction,
  type TransactionWriter,
} from '@timelined/core';
import { editorPreset, overwritePlugin } from '@timelined/presets';
import { describe, expect, it, vi } from 'vitest';
import { showChange } from './fixtures/preview';

/** `a` is selected, `b` follows it on the same Track, and `long` is on a second Track. */
function setup(policy: Plugin | ((tx: TransactionWriter, context: BeforeCommitContext) => void)) {
  let ids = 0;
  const onError = vi.fn();
  const timeline = createTimeline({
    defaultTracks: [{ id: 't1' }, { id: 't2' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 0, duration: 100 },
      { id: 'b', trackId: 't1', start: 200, duration: 100 },
      { id: 'long', trackId: 't2', start: 0, duration: 1000 },
    ],
    defaultSelection: { kind: 'item', ids: ['a'] },
    createId: () => `new${++ids}`,
    plugins: [...editorPreset(), typeof policy === 'function' ? { name: 'policy', beforeCommit: policy } : policy],
    onError,
  });
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  return { timeline, transactions, onError };
}

/** Moves `b` with `a`, as a ripple of the Track would. */
function follow(tx: TransactionWriter, { edit }: BeforeCommitContext): void {
  const moved = edit.items.updated.a;
  const b = tx.getItem('b');
  // biome-ignore lint/suspicious/noUnnecessaryConditions: `updated` is keyed by id and has `a` only when it was updated; Biome's types ignore noUncheckedIndexedAccess.
  if (moved && b) {
    tx.updateItem('b', { start: 200 + moved[1].start - moved[0].start });
  }
}

const preview = (timeline: ReturnType<typeof setup>['timeline']) => {
  const current = timeline.state.preview.get();
  return current && { items: Object.fromEntries(current.items), removed: [...current.removed] };
};

describe('the Preview of a move', () => {
  it('shows what the beforeCommit hooks write, as the commit will do it', () => {
    const { timeline } = setup(follow);

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    expect(preview(timeline)).toEqual({
      items: {
        a: { id: 'a', trackId: 't1', start: 50, duration: 100 },
        b: { id: 'b', trackId: 't1', start: 250, duration: 100 },
      },
      removed: [],
    });
  });

  it('commits nothing while the move changes', () => {
    const { timeline, transactions } = setup(follow);

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });
    showChange(timeline, { kind: 'move', delta: 60, trackDelta: 0 });

    expect([transactions, timeline.getItem('b')?.start]).toEqual([[], 200]);
  });

  it('has the Items that a hook removes as removed', () => {
    const { timeline } = setup(overwritePlugin());

    showChange(timeline, { kind: 'move', delta: 200, trackDelta: 0 });

    expect(preview(timeline)).toEqual({
      items: { a: { id: 'a', trackId: 't1', start: 200, duration: 100 } },
      removed: ['b'],
    });
  });

  it('has a part that a hook adds, with an id that stays while the move changes, and a new id at the commit', () => {
    const { timeline } = setup(overwritePlugin());

    showChange(timeline, { kind: 'move', delta: 400, trackDelta: 1 });
    const first = [...(timeline.state.preview.get()?.items.keys() ?? [])];
    showChange(timeline, { kind: 'move', delta: 410, trackDelta: 1 });
    const second = [...(timeline.state.preview.get()?.items.keys() ?? [])];
    const committed = timeline.commitPreview();

    expect([first.length, second, Object.keys(committed?.items.added ?? {})]).toEqual([3, first, ['new1']]);
  });

  it('tells a hook that it runs for a Preview', () => {
    const contexts: boolean[] = [];
    const { timeline } = setup((_, context) => contexts.push(context.preview));

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });
    timeline.commitPreview();

    expect(contexts).toEqual([true, false]);
  });

  it('shows the Items where they are when a hook aborts', () => {
    const { timeline } = setup(tx => tx.abort());

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    expect([timeline.state.preview.get()?.ids, preview(timeline)]).toEqual([['a'], { items: {}, removed: [] }]);
  });

  it('keeps the last Preview that worked when a hook throws, and the error goes to onError', () => {
    const error = new Error('hook');
    const { timeline, onError } = setup((tx, context) => {
      if ((context.edit.items.updated.a?.[1].start ?? 0) >= 60) {
        throw error;
      }
      follow(tx, context);
    });
    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    showChange(timeline, { kind: 'move', delta: 60, trackDelta: 0 });

    expect([preview(timeline)?.items.a?.start, preview(timeline)?.items.b?.start, onError.mock.calls]).toEqual([
      50,
      250,
      [[error]],
    ]);
  });

  it('shows the change without the hooks when a hook throws before a Preview worked', () => {
    const { timeline } = setup(() => {
      throw new Error('hook');
    });

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    expect(preview(timeline)).toEqual({
      items: { a: { id: 'a', trackId: 't1', start: 50, duration: 100 } },
      removed: [],
    });
  });

  it('runs the hooks in the call that changes the Preview', () => {
    const hook = vi.fn();
    const { timeline } = setup(hook);

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    expect(hook).toHaveBeenCalledOnce();
  });

  it('runs no hook for a move that changes nothing, as its commit runs none', () => {
    const hook = vi.fn();
    const { timeline } = setup(hook);

    showChange(timeline, { kind: 'move', delta: 0, trackDelta: 0 });

    expect(hook).not.toHaveBeenCalled();
  });

  it('has what a hook writes with a transact of its own, which joins the draft of the Preview', () => {
    const { timeline, transactions } = setup((_, { edit, timeline: own }) => {
      if (edit.items.updated.a) {
        own.transact(tx => tx.updateItem('b', { start: 300 }));
      }
    });

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    expect([timeline.state.preview.get()?.items.get('b')?.start, transactions]).toEqual([300, []]);
  });

  it('reports a hook that throws the same error once for a drag, not for each change of the Preview', () => {
    const { timeline, onError } = setup(() => {
      throw new Error('hook');
    });
    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    showChange(timeline, { kind: 'move', delta: 60, trackDelta: 0 });

    expect(onError).toHaveBeenCalledOnce();
  });

  it('reports a hook that throws the same error again in the next drag', () => {
    const { timeline, onError } = setup(() => {
      throw new Error('hook');
    });
    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });
    timeline.setPreview(null);

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    expect(onError).toHaveBeenCalledTimes(2);
  });

  it('is what the commit makes of controlled Items that the owner has not passed back yet', () => {
    const reported: AnyItem[][] = [];
    const timeline = createTimeline({
      items: [
        { id: 'a', start: 0, duration: 100 },
        { id: 'b', start: 500, duration: 100 },
      ],
      onItemsChange: next => reported.push(next),
      defaultSelection: { kind: 'item', ids: ['a'] },
      plugins: [...editorPreset(), { name: 'policy', beforeCommit: follow }],
    });
    timeline.transact(tx => tx.updateItem('b', { duration: 50 }));

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });
    const shown = timeline.state.preview.get()?.items.get('b');
    timeline.commitPreview();

    expect(shown).toEqual(reported.at(-1)?.find(item => item.id === 'b'));
  });

  it('shows the hook of a Plugin that is added during the Preview', () => {
    const { timeline } = setup(() => undefined);
    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    timeline.use({ name: 'follow', beforeCommit: follow });

    expect(timeline.state.preview.get()?.items.get('b')?.start).toBe(250);
  });

  it('moves a controlled Item as the owner was last told of it, before the owner passed it back', () => {
    const timeline = controlledTimeline();
    timeline.transact(tx => tx.updateItem('a', { duration: 50 }));

    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    expect(timeline.state.preview.get()?.items.get('a')).toEqual({ id: 'a', start: 50, duration: 50 });
  });

  it('ends with a Transaction on one of its controlled Items that the owner has not passed back yet', () => {
    const timeline = controlledTimeline();
    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    timeline.transact(tx => tx.updateItem('a', { duration: 50 }));

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('and its commit move a controlled Item from where the owner was last told it is', () => {
    const reported: AnyItem[][] = [];
    const timeline = controlledTimeline(next => reported.push(next));
    timeline.transact(tx => tx.updateItem('a', { start: 30 }));
    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });
    const shown = timeline.state.preview.get()?.items.get('a');

    timeline.commitPreview();

    expect([shown?.start, reported.at(-1)?.find(item => item.id === 'a')?.start]).toEqual([80, 80]);
  });

  it('goes back to the Items as they are when the owner of controlled Items did not take the change', async () => {
    const timeline = controlledTimeline();
    timeline.transact(tx => tx.updateItem('a', { duration: 50 }));
    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    await Promise.resolve();

    expect(timeline.state.preview.get()?.items.get('a')).toEqual({ id: 'a', start: 50, duration: 100 });
  });

  it('changes once for options that change both the Plugins and the Items', () => {
    const timeline = controlledTimeline();
    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });
    const shown: (number | undefined)[] = [];
    timeline.state.preview.subscribe(next => shown.push(next?.items.get('b')?.start));

    timeline.setOptions({
      items: [
        { id: 'a', start: 0, duration: 100 },
        { id: 'b', start: 200, duration: 100 },
      ],
      plugins: [...editorPreset(), { name: 'policy', beforeCommit: follow }],
    });

    expect(shown).toEqual([250]);
  });

  it('is null after setPreview with null', () => {
    const { timeline } = setup(follow);
    showChange(timeline, { kind: 'move', delta: 50, trackDelta: 0 });

    timeline.setPreview(null);

    expect(timeline.state.preview.get()).toBeNull();
  });
});

/** Controlled Items `a` and `b`, with `a` selected, and an owner that never passes a change back. */
function controlledTimeline(onItemsChange: (next: AnyItem[]) => void = () => undefined) {
  return createTimeline({
    items: [
      { id: 'a', start: 0, duration: 100 },
      { id: 'b', start: 500, duration: 100 },
    ],
    onItemsChange,
    defaultSelection: { kind: 'item', ids: ['a'] },
  });
}

describe('the Items of a lane during a Preview', () => {
  it('leave out the ones the Preview removes, and have the ones it adds', () => {
    const { timeline } = setup(overwritePlugin());
    const view = createView(timeline, { defaultViewport: { zoom: 1 }, snap: false });
    view.setWidth(2000);

    showChange(timeline, { kind: 'move', delta: 400, trackDelta: 1 });
    const [, , added] = [...(timeline.state.preview.get()?.items.keys() ?? [])];

    expect(view.visibleItems('t2').get()).toEqual(['long', 'a', added]);
  });

  it('leave out an Item that the Preview removes', () => {
    const { timeline } = setup(overwritePlugin());
    const view = createView(timeline, { defaultViewport: { zoom: 1 }, snap: false });
    view.setWidth(2000);

    showChange(timeline, { kind: 'move', delta: 200, trackDelta: 0 });

    expect(view.visibleItems('t1').get()).toEqual(['a']);
  });
});

describe('a grab step during a Preview', () => {
  it('steps from where the grabbed change puts the Item, not from where a hook holds it', () => {
    const { timeline } = setup((tx, { edit }) => {
      const moved = edit.items.updated.a;
      if (moved) {
        tx.updateItem('a', { start: moved[1].start + 7 });
      }
    });
    const view = createView(timeline, { defaultViewport: { zoom: 1 }, snap: false });
    view.setWidth(2000);
    timeline.commands.focus({ id: 'a' });
    timeline.commands.grab({});

    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);
    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);

    // Two steps of 10 from 0, and the 7 of the hook once: 34 if a step started where the hook holds the Item.
    expect(timeline.state.preview.get()?.items.get('a')?.start).toBe(27);
  });
});
