import {
  type AnyItem,
  type BeforeCommitContext,
  createTimeline,
  createView,
  overwrite,
  type Plugin,
  type Transaction,
  type TransactionWriter,
} from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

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
    plugins: defaults => [
      ...defaults,
      typeof policy === 'function' ? { name: 'policy', beforeCommit: policy } : policy,
    ],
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
  if (moved && b) {
    tx.updateItem('b', { start: 200 + moved[1].start - moved[0].start });
  }
}

const preview = (timeline: ReturnType<typeof setup>['timeline']) => ({
  items: Object.fromEntries(timeline.state.previews.get()),
  removed: [...timeline.state.previewRemoved.get()],
});

describe('the Preview of a Gesture', () => {
  it('shows what the beforeCommit hooks write, as the commit will do it', () => {
    const { timeline } = setup(follow);

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    expect(preview(timeline)).toEqual({
      items: {
        a: { id: 'a', trackId: 't1', start: 50, duration: 100 },
        b: { id: 'b', trackId: 't1', start: 250, duration: 100 },
      },
      removed: [],
    });
  });

  it('commits nothing while the Gesture changes', () => {
    const { timeline, transactions } = setup(follow);

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });
    timeline.setGesture({ kind: 'move', delta: 60, trackDelta: 0 });

    expect([transactions, timeline.getItem('b')?.start]).toEqual([[], 200]);
  });

  it('has the Items that a hook removes as removed', () => {
    const { timeline } = setup(overwrite());

    timeline.setGesture({ kind: 'move', delta: 200, trackDelta: 0 });

    expect(preview(timeline)).toEqual({
      items: { a: { id: 'a', trackId: 't1', start: 200, duration: 100 } },
      removed: ['b'],
    });
  });

  it('has a part that a hook adds, with an id that stays while the Gesture changes, and a new id at the commit', () => {
    const { timeline } = setup(overwrite());

    timeline.setGesture({ kind: 'move', delta: 400, trackDelta: 1 });
    const first = [...timeline.state.previews.get().keys()];
    timeline.setGesture({ kind: 'move', delta: 410, trackDelta: 1 });
    const second = [...timeline.state.previews.get().keys()];
    const committed = timeline.commitGesture();

    expect([first.length, second, Object.keys(committed?.items.added ?? {})]).toEqual([3, first, ['new1']]);
  });

  it('tells a hook that it runs for a Preview', () => {
    const contexts: boolean[] = [];
    const { timeline } = setup((_, context) => contexts.push(context.preview));

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });
    timeline.state.previews.get();
    timeline.commitGesture();

    expect(contexts).toEqual([true, false]);
  });

  it('shows the Items where they are when a hook aborts', () => {
    const { timeline } = setup(tx => tx.abort());

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    expect([timeline.state.gesture.get()?.delta, preview(timeline)]).toEqual([50, { items: {}, removed: [] }]);
  });

  it('shows the change without the hooks when a hook throws, and the error goes to onError', () => {
    const error = new Error('hook');
    const { timeline, onError } = setup(() => {
      throw error;
    });

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    expect([preview(timeline), onError.mock.calls]).toEqual([
      { items: { a: { id: 'a', trackId: 't1', start: 50, duration: 100 } }, removed: [] },
      [[error]],
    ]);
  });

  it('runs the hooks only when something reads it', () => {
    const hook = vi.fn();
    const { timeline } = setup(hook);

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    expect(hook).not.toHaveBeenCalled();
  });

  it('runs no hook for a Gesture that changes nothing, as its commit runs none', () => {
    const hook = vi.fn();
    const { timeline } = setup(hook);

    timeline.setGesture({ kind: 'move', delta: 0, trackDelta: 0 });
    timeline.state.previews.get();

    expect(hook).not.toHaveBeenCalled();
  });

  it('has what a hook writes with a transact of its own, which joins the draft of the Preview', () => {
    const { timeline, transactions } = setup((_, { edit, timeline: own }) => {
      if (edit.items.updated.a) {
        own.transact(tx => tx.updateItem('b', { start: 300 }));
      }
    });

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    expect([timeline.state.previews.get().get('b')?.start, transactions]).toEqual([300, []]);
  });

  it('reports a hook that throws the same error once for a drag, not for each change of the Gesture', () => {
    const { timeline, onError } = setup(() => {
      throw new Error('hook');
    });
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });
    timeline.state.previews.get();

    timeline.setGesture({ kind: 'move', delta: 60, trackDelta: 0 });
    timeline.state.previews.get();

    expect(onError).toHaveBeenCalledOnce();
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
      plugins: defaults => [...defaults, { name: 'policy', beforeCommit: follow }],
    });
    timeline.transact(tx => tx.updateItem('b', { duration: 50 }));

    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });
    const shown = timeline.state.previews.get().get('b');
    timeline.commitGesture();

    expect(shown).toEqual(reported.at(-1)?.find(item => item.id === 'b'));
  });

  it('shows the hook of a Plugin that is added during the Gesture', () => {
    const { timeline } = setup(() => undefined);
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });
    timeline.state.previews.get();

    timeline.use({ name: 'follow', beforeCommit: follow });

    expect(timeline.state.previews.get().get('b')?.start).toBe(250);
  });

  it('is empty without a Gesture', () => {
    const { timeline } = setup(follow);
    timeline.setGesture({ kind: 'move', delta: 50, trackDelta: 0 });

    timeline.setGesture(null);

    expect(preview(timeline)).toEqual({ items: {}, removed: [] });
  });
});

describe('the Items of a lane during a Gesture', () => {
  it('leave out the ones the Preview removes, and have the ones it adds', () => {
    const { timeline } = setup(overwrite());
    const view = createView(timeline, { defaultViewport: { zoom: 1 }, snap: false });
    view.setWidth(2000);

    timeline.setGesture({ kind: 'move', delta: 400, trackDelta: 1 });
    const [, , added] = [...timeline.state.previews.get().keys()];

    expect(view.visibleItems('t2').get()).toEqual(['long', 'a', added]);
  });

  it('leave out an Item that the Preview removes', () => {
    const { timeline } = setup(overwrite());
    const view = createView(timeline, { defaultViewport: { zoom: 1 }, snap: false });
    view.setWidth(2000);

    timeline.setGesture({ kind: 'move', delta: 200, trackDelta: 0 });

    expect(view.visibleItems('t1').get()).toEqual(['a']);
  });
});

describe('a grab step during a Gesture', () => {
  it('steps from where the Gesture puts the Item, not from where a hook holds it', () => {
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
    timeline.state.previews.get();
    timeline.run({ command: 'grabStep', args: { direction: 'later' } }, view);

    expect(timeline.state.gesture.get()?.delta).toBe(view.stepFrom(view.stepFrom(0, 'later'), 'later'));
  });
});
