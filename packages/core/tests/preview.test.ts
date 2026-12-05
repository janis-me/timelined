import { type BeforeCommitHook, createTimeline, type Item, type TransactionWriter } from '@timelined/core';
import { describe, expect, it, vi } from 'vitest';

/** `a` from 0 to 100 and `b` from 500 to 600, with `hook` as the beforeCommit hook of a Plugin. */
function setup(hook?: BeforeCommitHook) {
  const onError = vi.fn();
  const timeline = createTimeline({
    defaultItems: [
      { id: 'a', start: 0, duration: 100 },
      { id: 'b', start: 500, duration: 100 },
    ],
    plugins: hook ? [{ name: 'policy', beforeCommit: hook }] : [],
    onError,
  });
  const shown = () => {
    const preview = timeline.state.preview.get();
    return preview && { ids: preview.ids, items: [...preview.items.values()] };
  };
  return { timeline, onError, shown };
}

const moveTo =
  (id: string, start: number) =>
  (tx: TransactionWriter<Item>): void =>
    tx.updateItem(id, { start });

describe('a Preview whose write throws when it is made again', () => {
  it('for a change of the Items, keeps the last Preview that worked, and the error goes to onError', () => {
    const { timeline, onError, shown } = setup();
    const error = new Error('write');
    const write = vi.fn(moveTo('a', 50));
    timeline.setPreview({ ids: ['a'], write });
    write.mockImplementation(() => {
      throw error;
    });

    timeline.transact(moveTo('b', 700));

    expect([shown(), onError.mock.calls]).toEqual([
      { ids: ['a'], items: [{ id: 'a', start: 50, duration: 100 }] },
      [[error]],
    ]);
  });

  it('after a hook threw before any Preview worked, shows no Items, and its commit throws the error of the write', () => {
    const hookError = new Error('hook');
    const writeError = new Error('write');
    const { timeline, onError, shown } = setup(() => {
      throw hookError;
    });
    let writes = 0;

    timeline.setPreview({
      ids: ['a'],
      write: tx => {
        writes += 1;
        if (writes > 1) {
          throw writeError;
        }
        moveTo('a', 50)(tx);
      },
    });

    expect([shown(), onError.mock.calls]).toEqual([{ ids: ['a'], items: [] }, [[hookError]]]);
    expect(() => timeline.commitPreview()).toThrow(writeError);
  });
});

describe('a Preview whose hook sets another Preview', () => {
  it('shows the other one', () => {
    const { timeline, shown } = setup((_tx, { preview, command, timeline: own }) => {
      if (preview && command === 'first') {
        own.setPreview({ ids: ['b'], write: moveTo('b', 800), meta: { command: 'second' } });
      }
    });

    timeline.setPreview({ ids: ['a'], write: moveTo('a', 50), meta: { command: 'first' } });

    expect(shown()).toEqual({ ids: ['b'], items: [{ id: 'b', start: 800, duration: 100 }] });
  });
});
