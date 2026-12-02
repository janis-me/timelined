import {
  type BeforeCommitHook,
  createTimeline,
  createView,
  type TimelineInstance,
  type Transaction,
} from '@timelined/core';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';

let hooks = 0;

/** Adds a hook in a Plugin of its own, as an app adds one at runtime. Returns the function that removes it. */
function addHook(timeline: TimelineInstance, beforeCommit: BeforeCommitHook): () => void {
  hooks += 1;
  return timeline.use({ name: `hook-${hooks}`, beforeCommit });
}

/** `a` from 0 to 100 and `b` from 200 to 300, on the Track `t1`. */
function setup() {
  const timeline = createTimeline({
    plugins: editorPreset(),
    defaultTracks: [{ id: 't1' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 0, duration: 100 },
      { id: 'b', trackId: 't1', start: 200, duration: 100 },
    ],
  });
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  return { timeline, transactions };
}

describe('tx.abort', () => {
  it('makes transact return null', () => {
    const { timeline } = setup();

    const result = timeline.transact(tx => {
      tx.updateItem('a', { start: 50 });
      tx.abort();
    });

    expect(result).toBeNull();
  });

  it('leaves the records as they were, and emits nothing', () => {
    const { timeline, transactions } = setup();

    timeline.transact(tx => {
      tx.updateItem('a', { start: 50 });
      tx.abort();
    });

    expect([timeline.getItem('a')?.start, transactions.length]).toEqual([0, 0]);
  });

  it('in a nested transact ends the outer Transaction too', () => {
    const { timeline, transactions } = setup();

    timeline.transact(tx => {
      tx.updateItem('a', { start: 50 });
      timeline.transact(inner => inner.abort());
    });

    expect(transactions).toHaveLength(0);
  });
});

describe('a beforeCommit hook', () => {
  it('writes into the same Transaction', () => {
    const { timeline, transactions } = setup();
    addHook(timeline, tx => {
      if (tx.getItem('a')?.start === 50) {
        tx.updateItem('b', { start: 250 });
      }
    });

    timeline.transact(tx => tx.updateItem('a', { start: 50 }));

    expect([transactions.length, Object.keys(transactions[0]?.items.updated ?? {})]).toEqual([1, ['a', 'b']]);
  });

  it('sees the squashed changes so far', () => {
    const { timeline } = setup();
    const seen: unknown[] = [];
    addHook(timeline, tx => {
      const { items } = tx.diff();
      seen.push([Object.keys(items.added), Object.keys(items.updated), Object.keys(items.removed)]);
    });

    timeline.transact(tx => {
      tx.addItem({ id: 'c', trackId: 't1', start: 500, duration: 10 });
      tx.updateItem('a', { start: 10 });
      tx.updateItem('a', { start: 0 });
      tx.removeItem('b');
    });

    expect(seen).toEqual([[['c'], [], ['b']]]);
  });

  it('reads a Track as the Transaction has it so far', () => {
    const { timeline } = setup();
    const seen: unknown[] = [];
    addHook(timeline, tx => {
      seen.push(tx.getTrack('t1')?.collapsed);
    });

    timeline.transact(tx => tx.updateTrack('t1', { collapsed: true }));

    expect(seen).toEqual([true]);
  });

  it('runs again until a round changes nothing', () => {
    const { timeline } = setup();
    let rounds = 0;
    addHook(timeline, tx => {
      rounds += 1;
      const start = tx.getItem('a')?.start ?? 0;
      if (start < 30) {
        tx.updateItem('a', { start: start + 10 });
      }
    });

    timeline.transact(tx => tx.updateItem('a', { start: 1 }));

    expect(rounds).toBe(4);
  });

  it('does not count a record that a round adds and removes again as a change', () => {
    const { timeline } = setup();
    let rounds = 0;
    addHook(timeline, tx => {
      rounds += 1;
      tx.addItem({ id: 'scratch', trackId: 't1', start: 0, duration: 1 });
      tx.removeItem('scratch');
    });

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(rounds).toBe(1);
  });

  it('leaves the committed Transaction as it is when it reads the diff', () => {
    const { timeline, transactions } = setup();
    addHook(timeline, tx => {
      tx.diff();
    });

    timeline.transact(tx => {
      tx.updateItem('a', { start: 10 });
      tx.updateItem('b', { start: 200 });
    });

    expect(Object.keys(transactions[0]?.items.updated ?? {})).toEqual(['a']);
  });

  it('gets the source and the name of a Command that a key ran', () => {
    const { timeline } = setup();
    const seen: unknown[] = [];
    addHook(timeline, (_, { source, command }) => seen.push([source, command]));
    timeline.commands.select({ ids: ['a'] });

    timeline.run({ command: 'move', args: { delta: 5 } }, createView(timeline));

    expect(seen).toEqual([['user', 'move']]);
  });

  it('does not count a write that leaves a record as it was as a change', () => {
    const { timeline } = setup();
    let rounds = 0;
    addHook(timeline, tx => {
      rounds += 1;
      tx.updateItem('b', { start: 200 });
    });

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(rounds).toBe(1);
  });

  it('makes the Timeline throw after 100 rounds that all changed something', () => {
    const { timeline, transactions } = setup();
    addHook(timeline, tx => tx.updateItem('a', { start: (tx.getItem('a')?.start ?? 0) + 1 }));

    expect(() => timeline.transact(tx => tx.updateItem('b', { start: 210 }))).toThrow(
      expect.objectContaining({ code: 'too-many-rounds' }),
    );
    expect(transactions).toHaveLength(0);
  });

  it('can abort the Transaction', () => {
    const { timeline, transactions } = setup();
    addHook(timeline, tx => {
      if ((tx.getItem('a')?.start ?? 0) < 0) {
        tx.abort();
      }
    });

    timeline.transact(tx => tx.updateItem('a', { start: -10 }));

    expect(transactions).toHaveLength(0);
  });

  it('can abort after an earlier hook wrote', () => {
    const { timeline, transactions } = setup();
    addHook(timeline, tx => tx.updateItem('b', { start: 250 }));
    addHook(timeline, tx => tx.abort());

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect([transactions.length, timeline.getItem('b')?.start]).toEqual([0, 200]);
  });

  it('does not run in the round where an earlier hook removed it', () => {
    const { timeline } = setup();
    let runs = 0;
    const removeSecond = () => second();
    addHook(timeline, () => removeSecond());
    const second = addHook(timeline, () => {
      runs += 1;
    });

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(runs).toBe(0);
  });

  it('aborts the Transaction with an error it throws, which the caller gets', () => {
    const { timeline, transactions } = setup();
    addHook(timeline, () => {
      throw new Error('no');
    });

    expect(() => timeline.transact(tx => tx.updateItem('a', { start: 5 }))).toThrow('no');
    expect(transactions).toHaveLength(0);
  });

  it('gets the source, the command and the meta of the Transaction', () => {
    const { timeline } = setup();
    const seen: unknown[] = [];
    addHook(timeline, (_, { source, command, meta }) => seen.push({ source, command, meta }));

    timeline.transact(tx => tx.updateItem('a', { start: 5 }), { command: 'edit', meta: { reason: 'test' } });

    expect(seen).toEqual([{ source: 'api', command: 'edit', meta: { reason: 'test' } }]);
  });

  it('gets the edit of the function of the Transaction, without what hooks wrote', () => {
    const { timeline } = setup();
    const edits: string[][] = [];
    addHook(timeline, tx => tx.updateItem('b', { start: 250 }));
    addHook(timeline, (_, { edit }) => edits.push(Object.keys(edit.items.updated)));

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(edits).toEqual([['a'], ['a']]);
  });

  it('gets the Timeline', () => {
    const { timeline } = setup();
    let seen: unknown;
    addHook(timeline, (_, context) => {
      seen = context.timeline;
    });

    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(seen).toBe(timeline);
  });

  it('does not run for a Transaction from a history or another copy of the document', () => {
    const { timeline } = setup();
    let runs = 0;
    addHook(timeline, () => {
      runs += 1;
    });

    timeline.transact(tx => tx.updateItem('a', { start: 5 }), { source: 'history' });
    timeline.transact(tx => tx.updateItem('a', { start: 6 }), { source: 'remote' });

    expect(runs).toBe(0);
  });

  it('runs before the cascade, so it can move the Items of a removed Track away', () => {
    const { timeline } = setup();
    timeline.transact(tx => tx.addTrack({ id: 't2' }));
    addHook(timeline, tx => {
      if (tx.getTrack('t1') === undefined && tx.getItem('a')?.trackId === 't1') {
        tx.updateItem('a', { trackId: 't2' });
      }
    });

    timeline.transact(tx => tx.removeTrack('t1'));

    expect([timeline.getItem('a')?.trackId, timeline.getItem('b')]).toEqual(['t2', undefined]);
  });

  it('stops running once it is removed', () => {
    const { timeline } = setup();
    let runs = 0;
    const remove = addHook(timeline, () => {
      runs += 1;
    });

    remove();
    timeline.transact(tx => tx.updateItem('a', { start: 5 }));

    expect(runs).toBe(0);
  });
});

describe('an announcement after a beforeCommit hook stopped the change', () => {
  /** `a` is selected and has the Focus, and a hook aborts every Transaction. */
  function aborting() {
    const { timeline } = setup();
    timeline.commands.select({ ids: ['a'] });
    timeline.commands.focus({ id: 'a' });
    addHook(timeline, tx => tx.abort());
    const messages: string[] = [];
    timeline.on('announce', ({ message }) => messages.push(message));
    return { timeline, messages };
  }

  it('says that a nudge did not move anything', () => {
    const { timeline, messages } = aborting();

    timeline.commands.nudge({ direction: 'later' });

    expect(messages).toEqual(['Cannot go further.']);
  });

  it('says that a drop was cancelled, and where the Item is', () => {
    const { timeline, messages } = aborting();
    timeline.commands.grab({});
    timeline.run({ command: 'grabStep', args: { direction: 'later' } });

    timeline.commands.drop();

    expect(messages.at(-1)).toBe('Cancelled, back at 0:00.000.');
  });
});
