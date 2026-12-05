import { createTimeline, createView, type Transaction } from '@timelined/core';
import type { Constraint } from '@timelined/plugins';
import { durationConstraint, grabMode, splitItem } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';
import type { PresetOptions } from './fixtures/options';
import { showChange } from './fixtures/preview';

const invalid = expect.objectContaining({ code: 'invalid-argument' });
const noMods = { shift: false, alt: false, mod: false, repeat: false };

/**
 * `a` from 100 to 200 and `b` from 150 to 350 are selected, `c` from 100 to 300 is not, and `point` at 150 is a selected
 * Point. `a` has the Focus.
 */
/** The right part of `a` is `a-right`, unless `options` says otherwise. */
function setup(
  options: PresetOptions = {
    createId: context => (context.kind === 'item' ? `${context.source.id}-right` : 'transaction'),
  },
) {
  const timeline = createTimeline({
    plugins: editorPreset(),
    defaultTracks: [{ id: 't1' }, { id: 't2' }, { id: 't3' }],
    defaultItems: [
      { id: 'a', trackId: 't1', start: 100, duration: 100, label: 'Intro', type: 'clip' },
      { id: 'b', trackId: 't2', start: 150, duration: 200 },
      { id: 'c', trackId: 't3', start: 100, duration: 200 },
      { id: 'point', trackId: 't1', start: 150 },
    ],
    defaultSelection: { kind: 'item', ids: ['a', 'b', 'point'] },
    ...options,
  });
  timeline.commands.focus({ id: 'a' });
  const transactions: Transaction[] = [];
  timeline.on('transaction', transaction => transactions.push(transaction));
  /** The Items of a Track in time order, as [id, start, duration]. */
  const itemsOn = (trackId: string) =>
    timeline
      .queryRange(trackId, 0, 1000)
      .map(item => [item.id, item.start, item.duration])
      .sort((x, y) => Number(x[1]) - Number(y[1]));
  return { timeline, transactions, itemsOn };
}

describe('the split Command', () => {
  it('cuts every selected Item that the time is inside into a left and a right part', () => {
    const { timeline, itemsOn } = setup();

    timeline.commands.split({ at: 180 });

    expect([itemsOn('t1'), itemsOn('t2')]).toEqual([
      [
        ['a', 100, 80],
        ['point', 150, undefined],
        ['a-right', 180, 20],
      ],
      [
        ['b', 150, 30],
        ['b-right', 180, 170],
      ],
    ]);
  });

  it('gives the right part the other fields of the Item', () => {
    const { timeline } = setup();

    timeline.commands.split({ at: 180 });
    const right = timeline.getItem('a-right');

    expect([right?.trackId, right?.label, right?.type]).toEqual(['t1', 'Intro', 'clip']);
  });

  it('cuts all of them in one Transaction', () => {
    const { timeline, transactions } = setup();

    timeline.commands.split({ at: 180 });

    expect(transactions).toHaveLength(1);
  });

  it('leaves the Items that are not selected whole', () => {
    const { timeline, itemsOn } = setup();

    timeline.commands.split({ at: 180 });

    expect(itemsOn('t3')).toEqual([['c', 100, 200]]);
  });

  it('cuts at the current time without a time', () => {
    const { timeline, itemsOn } = setup();
    timeline.commands.seek({ time: 120 });

    timeline.commands.split({});

    expect(itemsOn('t1').map(([, start]) => start)).toEqual([100, 120, 150]);
  });

  it('leaves an Item whole when the time is on its start or its end', () => {
    const { timeline, itemsOn } = setup();

    timeline.commands.split({ at: 200 });

    expect(itemsOn('t1')).toEqual([
      ['a', 100, 100],
      ['point', 150, undefined],
    ]);
  });

  it('keeps the Selection and the Focus on the left parts, which keep their ids', () => {
    const { timeline } = setup();

    timeline.commands.split({ at: 180 });

    expect([timeline.state.selection.get().ids, timeline.state.focus.get()?.id]).toEqual([['a', 'b', 'point'], 'a']);
  });

  it('ends a Preview of an Item that it cuts', () => {
    const { timeline } = setup();
    showChange(timeline, { kind: 'move', delta: 10, trackDelta: 0 });

    timeline.commands.split({ at: 180 });

    expect(timeline.state.preview.get()).toBeNull();
  });

  it('leaves a Preview alone when a Constraint rejects the split', () => {
    const noSplit: Constraint = { key: 'no-split', apply: proposal => (proposal.kind === 'split' ? null : proposal) };
    const { timeline } = setup({ lists: { constraints: defaults => [...defaults, noSplit] } });
    showChange(timeline, { kind: 'move', delta: 10, trackDelta: 0 });

    timeline.commands.split({ at: 180 });

    expect(timeline.state.preview.get()?.items.get('a')?.start).toBe(110);
  });

  it('does nothing and leaves the key to the page when no selected Item is cut', () => {
    const { timeline, transactions } = setup();

    expect([timeline.commands.split({ at: 900 }), transactions.length]).toEqual([false, 0]);
  });

  it('throws for a time that is not finite', () => {
    const { timeline } = setup();

    expect(() => timeline.commands.split({ at: Number.NaN })).toThrow(invalid);
  });
});

describe('the ids of the right parts', () => {
  it('come from createId, which gets the Item that was cut as it was before', () => {
    const contexts: string[][] = [];
    const { timeline } = setup({
      createId: context => {
        if (context.kind !== 'item') {
          return 'transaction';
        }
        contexts.push([context.kind, context.source.id, String(context.source.duration)]);
        return `${context.source.id}-right`;
      },
    });

    timeline.commands.split({ at: 180 });

    expect(contexts).toEqual([
      ['item', 'a', '100'],
      ['item', 'b', '200'],
    ]);
  });

  it('are different from each other and from the left parts without createId', () => {
    const { timeline } = setup({});

    timeline.commands.split({ at: 180 });
    const ids = [...timeline.state.items.get().keys()];

    expect([ids.length, new Set(ids).size]).toEqual([6, 6]);
  });

  it('make the split throw, and cut nothing, when createId returns an id that exists', () => {
    const { timeline, transactions } = setup({ createId: () => 'c' });

    expect(() => timeline.commands.split({ at: 180 })).toThrow(expect.objectContaining({ code: 'duplicate-id' }));
    expect([transactions.length, timeline.getItem('a')?.duration]).toEqual([0, 100]);
  });
});

describe('a split and the Constraints', () => {
  it('is rejected when a part would be shorter than the minimum duration', () => {
    const { timeline, transactions } = setup({
      lists: {
        constraints: defaults => [...defaults.filter(rule => rule.key !== 'duration'), durationConstraint({ min: 40 })],
      },
    });

    timeline.commands.split({ at: 180 });

    expect(transactions).toHaveLength(0);
  });

  it('is rejected by default when a part would be shorter than one time unit', () => {
    const { timeline, transactions } = setup();

    timeline.commands.split({ at: 199.5 });

    expect(transactions).toHaveLength(0);
  });

  it('can be rejected by a rule of the app, which keeps the key from the page', () => {
    const noSplit: Constraint = { key: 'no-split', apply: proposal => (proposal.kind === 'split' ? null : proposal) };
    const { timeline, transactions } = setup({ lists: { constraints: defaults => [...defaults, noSplit] } });

    expect([timeline.commands.split({ at: 180 }), transactions.length]).toEqual([true, 0]);
  });

  it('gets the Items that would be cut', () => {
    const seen: string[][] = [];
    const spy: Constraint = {
      key: 'spy',
      apply: proposal => {
        seen.push(proposal.items.map(item => item.id));
        return proposal;
      },
    };
    const { timeline } = setup({ lists: { constraints: defaults => [...defaults, spy] } });

    timeline.commands.split({ at: 180 });

    expect(seen).toEqual([['a', 'b']]);
  });

  it('can move the time, and then cuts only the Items that the new time is inside', () => {
    const later: Constraint = {
      key: 'later',
      apply: proposal => (proposal.kind === 'split' ? { ...proposal, at: 250 } : proposal),
    };
    const { timeline, itemsOn } = setup({ lists: { constraints: defaults => [...defaults, later] } });

    timeline.commands.split({ at: 180 });

    expect([itemsOn('t1')[0], itemsOn('t2').map(([, start]) => start)]).toEqual([
      ['a', 100, 100],
      [150, 250],
    ]);
  });

  it('cuts nothing when a Constraint moves the time outside every Item, and still keeps the key from the page', () => {
    const outside: Constraint = {
      key: 'outside',
      apply: proposal => (proposal.kind === 'split' ? { ...proposal, at: 900 } : proposal),
    };
    const { timeline, transactions } = setup({ lists: { constraints: defaults => [...defaults, outside] } });

    expect([timeline.commands.split({ at: 180 }), transactions.length]).toEqual([true, 0]);
  });

  it('is checked for the minimum duration only on the Items that the moved time is still inside', () => {
    const later: Constraint = {
      key: 'later',
      apply: proposal => (proposal.kind === 'split' ? { ...proposal, at: 250 } : proposal),
    };
    const { timeline, itemsOn } = setup({ lists: { constraints: defaults => [later, ...defaults] } });

    timeline.commands.split({ at: 180 });

    expect(itemsOn('t2').map(([, start]) => start)).toEqual([150, 250]);
  });

  it('throws when a Constraint turns it into another kind of change', () => {
    const toMove: Constraint = { key: 'to-move', apply: () => ({ kind: 'move', delta: 0, trackDelta: 0 }) };
    const { timeline } = setup({ lists: { constraints: defaults => [...defaults, toMove] } });

    expect(() => timeline.commands.split({ at: 180 })).toThrow(invalid);
  });
});

describe('the default Binding for a split', () => {
  it('splits the selected Items at the current time with the S key', () => {
    const { timeline, itemsOn } = setup();
    const view = createView(timeline);
    timeline.commands.seek({ time: 180 });

    view.input({ type: 'key', key: 's', code: 'KeyS', ...noMods });

    expect(itemsOn('t2').map(([, start]) => start)).toEqual([150, 180]);
  });

  it('does nothing while keys grab the Items', () => {
    const { timeline, transactions } = setup();
    const view = createView(timeline);
    timeline.commands.seek({ time: 180 });
    timeline.commands.grab({});

    view.input({ type: 'key', key: 's', code: 'KeyS', ...noMods });

    expect([transactions.length, grabMode.active({ timeline, view })]).toEqual([0, true]);
  });
});

describe('splitItem', () => {
  const clip = { id: 'a', start: 100, duration: 100, label: 'Intro', type: 'clip' };

  /** `a` from 100 to 200, whose right part gets the id `a-right`, unless `createId` says otherwise. */
  function timelineWithClip(createId: () => string = () => 'a-right') {
    return createTimeline({
      defaultItems: [clip],
      createId,
      itemTypes: { clip: { onSplit: (item, at) => [{}, { label: `${item.label} from ${at}` }] } },
    });
  }

  it('cuts an Item: the left part keeps the id, and the right part gets a new one and the patch of its type', () => {
    const timeline = timelineWithClip();

    timeline.transact(tx => splitItem(timeline, tx, 'a', 150));

    expect([timeline.getItem('a'), timeline.getItem('a-right')]).toEqual([
      { ...clip, duration: 50 },
      { ...clip, id: 'a-right', start: 150, duration: 50, label: 'Intro from 150' },
    ]);
  });

  it('returns the id of the right part', () => {
    const timeline = timelineWithClip();
    let right: string | null = null;

    timeline.transact(tx => {
      right = splitItem(timeline, tx, 'a', 150);
    });

    expect(right).toBe('a-right');
  });

  it('leaves the Item as it was when the id of the right part is taken', () => {
    const timeline = timelineWithClip(() => 'a');

    timeline.transact(tx => {
      expect(() => splitItem(timeline, tx, 'a', 150)).toThrow();
    });

    expect(timeline.getItem('a')).toEqual(clip);
  });

  it('cuts nothing and returns null for a time that is not inside the Item', () => {
    const timeline = timelineWithClip();
    let right: string | null = 'unset';

    const transaction = timeline.transact(tx => {
      right = splitItem(timeline, tx, 'a', 200);
    });

    expect([right, transaction]).toEqual([null, null]);
  });
});
