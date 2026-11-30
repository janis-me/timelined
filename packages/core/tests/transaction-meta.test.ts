import { createTimeline, createView, editorPreset, type TimelineOptions, type Transaction } from '@timelined/core';
import { describe, expect, it } from 'vitest';

declare module '@timelined/core' {
  interface Commands {
    /** A Command of this test that runs another one. */
    moveTwenty: undefined;
    /** A Command of this test that throws. */
    fail: undefined;
  }
}

const noMods = { shift: false, alt: false, mod: false, repeat: false };

/** `a` from 0 to 100 is selected and has the Focus. */
function setup(options: TimelineOptions = {}) {
  const timeline = createTimeline({
    plugins: editorPreset(),
    defaultItems: [{ id: 'a', start: 0, duration: 100 }],
    defaultSelection: { kind: 'item', ids: ['a'] },
    ...options,
  });
  timeline.commands.focus({ id: 'a' });
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  const last = () => {
    const transaction = transactions.at(-1);
    return transaction && { source: transaction.source, command: transaction.command, meta: transaction.meta };
  };
  return { timeline, transactions, last };
}

describe('the source of a Transaction', () => {
  it('is "api" for transact without one', () => {
    const { timeline, last } = setup();

    timeline.transact(tx => tx.updateItem('a', { start: 10 }));

    expect(last()?.source).toBe('api');
  });

  it('is what transact is given', () => {
    const { timeline, last } = setup();

    timeline.transact(tx => tx.updateItem('a', { start: 10 }), { source: 'remote' });

    expect(last()?.source).toBe('remote');
  });

  it('is "api" for a Command that code calls', () => {
    const { timeline, last } = setup();

    timeline.commands.move({ delta: 10 });

    expect(last()?.source).toBe('api');
  });

  it('is "user" for a Command that a key runs', () => {
    const { timeline, last } = setup();

    createView(timeline).input({ type: 'key', key: 'ArrowRight', ...noMods, alt: true });

    expect(last()?.source).toBe('user');
  });

  it('is "user" for a drag that commits', () => {
    const { timeline, last } = setup();
    const view = createView(timeline);
    view.input({ type: 'dragStart', target: { kind: 'item', id: 'a' }, x: 0, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 50, trackIndex: 0 });

    view.input({ type: 'dragEnd', cancelled: false });

    expect(last()).toEqual({ source: 'user', command: 'move', meta: undefined });
  });

  it('is "user" with the command "resize" for a drag on an edge that commits', () => {
    const { timeline, last } = setup();
    const view = createView(timeline);
    view.input({ type: 'dragStart', target: { kind: 'itemEdge', id: 'a', edge: 'end' }, x: 100, trackIndex: 0 });
    view.input({ type: 'dragMove', x: 150, trackIndex: 0 });

    view.input({ type: 'dragEnd', cancelled: false });

    expect([last()?.source, last()?.command]).toEqual(['user', 'resize']);
  });

  it('is that of the outer Command, which a View ran, for a Command it runs', () => {
    const { timeline, last } = setup({
      plugins: [
        ...editorPreset(),
        { name: 'app', commands: { moveTwenty: { run: ({ timeline: own }) => own.commands.move({ delta: 20 }) } } },
      ],
    });

    timeline.run({ command: 'moveTwenty' }, createView(timeline));

    expect(last()?.source).toBe('user');
  });

  it('is "api" again after a Command that threw', () => {
    const { timeline, last } = setup({
      plugins: [
        ...editorPreset(),
        {
          name: 'app',
          commands: {
            fail: {
              run: () => {
                throw new Error('fail');
              },
            },
          },
        },
      ],
    });
    expect(() => timeline.run({ command: 'fail' }, createView(timeline))).toThrow('fail');

    timeline.transact(tx => tx.updateItem('a', { start: 10 }));

    expect([last()?.source, last()?.command]).toEqual(['api', undefined]);
  });

  it('is "api" for a Transaction that a listener makes while a Command of a View runs', () => {
    const { timeline, transactions } = setup();
    timeline.on('transaction', transaction => {
      if (transaction.command === 'move') {
        timeline.transact(tx => tx.updateItem('a', { label: 'moved' }));
      }
    });

    timeline.run({ command: 'move', args: { delta: 10 } }, createView(timeline));

    expect(transactions.map(transaction => [transaction.source, transaction.command])).toEqual([
      ['user', 'move'],
      ['api', undefined],
    ]);
  });

  it('is that of the outer transact, which a nested one joins', () => {
    const { timeline, last } = setup();

    timeline.transact(
      () => {
        timeline.transact(tx => tx.updateItem('a', { start: 10 }), { source: 'remote', command: 'inner' });
      },
      { command: 'outer' },
    );

    expect([last()?.source, last()?.command]).toEqual(['api', 'outer']);
  });

  it('is "api" for a Preview without a source that code commits', () => {
    const { timeline, last } = setup();
    timeline.setPreview({ ids: ['a'], write: tx => tx.updateItem('a', { start: 10 }) });

    timeline.commitPreview();

    expect(last()?.source).toBe('api');
  });
});

describe('the command of a Transaction', () => {
  it('is the name of the Command that made it', () => {
    const { timeline, last } = setup();

    timeline.commands.split({ at: 50 });

    expect(last()?.command).toBe('split');
  });

  it('is the name of the outer Command when one Command runs another', () => {
    const { timeline, last } = setup({
      plugins: [
        ...editorPreset(),
        { name: 'app', commands: { moveTwenty: { run: ({ timeline: own }) => own.commands.move({ delta: 20 }) } } },
      ],
    });

    timeline.commands.moveTwenty();

    expect(last()?.command).toBe('moveTwenty');
  });

  it('is what transact is given, with the meta', () => {
    const { timeline, last } = setup();

    timeline.transact(tx => tx.updateItem('a', { start: 10 }), { command: 'myEdit', meta: { reason: 'test' } });

    expect(last()).toEqual({ source: 'api', command: 'myEdit', meta: { reason: 'test' } });
  });

  it('is not there for transact without one', () => {
    const { timeline, last } = setup();

    timeline.transact(tx => tx.updateItem('a', { start: 10 }));

    expect(last()?.command).toBeUndefined();
  });
});

describe('a Transaction that a listener starts while a Command runs', () => {
  it('is not one of the Command, from a subscription to the state', () => {
    const { timeline } = setup({
      defaultItems: [
        { id: 'a', start: 0, duration: 100 },
        { id: 'b', start: 200 },
      ],
    });
    const view = createView(timeline);
    const own: (Transaction | null)[] = [];
    let done = false;
    timeline.state.items.subscribe(() => {
      if (!done) {
        done = true;
        own.push(timeline.transact(tx => tx.updateItem('b', { start: 300 })));
      }
    });

    timeline.run({ command: 'remove' }, view);

    expect(own.map(tx => tx && { source: tx.source, command: tx.command })).toEqual([
      { source: 'api', command: undefined },
    ]);
  });

  it('is not one of the Command, from an announce listener', () => {
    const { timeline } = setup({
      defaultItems: [
        { id: 'a', start: 0, duration: 100 },
        { id: 'b', start: 200 },
      ],
    });
    const view = createView(timeline);
    const own: (Transaction | null)[] = [];
    let done = false;
    timeline.on('announce', () => {
      if (!done) {
        done = true;
        own.push(timeline.transact(tx => tx.updateItem('b', { start: 300 })));
      }
    });

    timeline.run({ command: 'nudge', args: { direction: 'later' } }, view);

    expect(own.map(tx => tx && { source: tx.source, command: tx.command })).toEqual([
      { source: 'api', command: undefined },
    ]);
  });
});

describe('the id of a Transaction', () => {
  it('comes from createId with the kind "transaction"', () => {
    const { timeline, transactions } = setup({
      createId: context => (context.kind === 'transaction' ? 'tx-1' : `${context.source.id}-copy`),
    });

    timeline.transact(tx => tx.updateItem('a', { start: 10 }));

    expect(transactions[0]?.id).toBe('tx-1');
  });

  it('is a different UUID for each Transaction without createId', () => {
    const { timeline, transactions } = setup();

    timeline.transact(tx => tx.updateItem('a', { start: 10 }));
    timeline.transact(tx => tx.updateItem('a', { start: 20 }));
    const ids = transactions.map(transaction => transaction.id);

    expect([ids.every(id => /^[0-9a-f-]{36}$/.test(id)), new Set(ids).size]).toEqual([true, 2]);
  });
});
