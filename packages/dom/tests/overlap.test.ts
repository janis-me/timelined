import { describe, expect, it } from 'vitest';
import { mountRegistered } from './fixtures/mount';
import { showChange } from './fixtures/preview';

describe('data-overlap on an Item', () => {
  it('is on two Items that overlap on their Track', () => {
    const { timeline, a, b } = mountRegistered();

    timeline.transact(tx => tx.updateItem('b', { start: 500 }));

    expect([a.hasAttribute('data-overlap'), b.hasAttribute('data-overlap')]).toEqual([true, true]);
  });

  it('is not on Items that only touch', () => {
    const { timeline, a, b } = mountRegistered();

    timeline.transact(tx => tx.updateItem('b', { start: 1000 }));

    expect([a.hasAttribute('data-overlap'), b.hasAttribute('data-overlap')]).toEqual([false, false]);
  });

  it('follows the Preview, before it commits', () => {
    const { timeline, a, b } = mountRegistered();
    timeline.commands.select({ ids: ['b'] });

    showChange(timeline, { kind: 'move', delta: -1500, trackDelta: 0 });

    expect([a.hasAttribute('data-overlap'), b.hasAttribute('data-overlap')]).toEqual([true, true]);
  });

  it('stays on two Items that overlap during a Preview of no Items, as of a Key mode before its first change', () => {
    const { timeline, a, b } = mountRegistered();
    timeline.transact(tx => tx.updateItem('b', { start: 500 }));

    timeline.setPreview({ ids: [], write: () => undefined, keyMode: { active: () => true, exclusive: true } });

    expect([a.hasAttribute('data-overlap'), b.hasAttribute('data-overlap')]).toEqual([true, true]);
  });

  it('is not on a Point inside another Item', () => {
    const { timeline, a } = mountRegistered();

    timeline.transact(tx => tx.putItem({ id: 'b', start: 500 }));

    expect(a.hasAttribute('data-overlap')).toBe(false);
  });

  it('is not on a Span of no duration inside another Item, nor on that Item', () => {
    const { timeline, a, b } = mountRegistered();

    timeline.transact(tx => tx.updateItem('b', { start: 500, duration: 0 }));

    expect([a.hasAttribute('data-overlap'), b.hasAttribute('data-overlap')]).toEqual([false, false]);
  });

  it('goes from an Item that is removed while its element is still registered', () => {
    const { timeline, b } = mountRegistered();
    timeline.transact(tx => tx.updateItem('b', { start: 500 }));

    timeline.transact(tx => tx.removeItem('b'));

    expect(b.hasAttribute('data-overlap')).toBe(false);
  });

  it('goes once they no longer overlap', () => {
    const { timeline, a } = mountRegistered();
    timeline.transact(tx => tx.updateItem('b', { start: 500 }));

    timeline.transact(tx => tx.updateItem('b', { start: 2000 }));

    expect(a.hasAttribute('data-overlap')).toBe(false);
  });
});

describe('data-overlap during a Preview', () => {
  it('is not on an Item over one that the Preview removes', () => {
    const { timeline, b } = mountRegistered();
    timeline.use({
      name: 'remove-covered',
      beforeCommit(tx, { edit }) {
        if (edit.items.updated.b && tx.getItem('a')) {
          tx.removeItem('a');
        }
      },
    });
    timeline.commands.select({ ids: ['b'] });

    showChange(timeline, { kind: 'move', delta: -1500, trackDelta: 0 });

    expect(b.hasAttribute('data-overlap')).toBe(false);
  });
});
