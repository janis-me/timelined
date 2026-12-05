import { describe, expect, it } from 'vitest';
import { composeDiffs } from '../compose';

const none = { added: {}, updated: {}, removed: {} };
const a0 = { id: 'a', start: 0 };
const a1 = { id: 'a', start: 1 };
const a2 = { id: 'a', start: 2 };

describe('composeDiffs', () => {
  it('joins two updates of a record into one from the first value to the last', () => {
    const diff = composeDiffs({ ...none, updated: { a: [a0, a1] } }, { ...none, updated: { a: [a1, a2] } });

    expect(diff).toEqual({ ...none, updated: { a: [a0, a2] } });
  });

  it('keeps a record that is added and then updated as added, with its last value', () => {
    const diff = composeDiffs({ ...none, added: { a: a0 } }, { ...none, updated: { a: [a0, a1] } });

    expect(diff).toEqual({ ...none, added: { a: a1 } });
  });

  it('leaves no trace of a record that is added and then removed', () => {
    const diff = composeDiffs({ ...none, added: { a: a0 } }, { ...none, removed: { a: a0 } });

    expect(diff).toEqual(none);
  });

  it('removes a record that is updated and then removed, from its first value', () => {
    const diff = composeDiffs({ ...none, updated: { a: [a0, a1] } }, { ...none, removed: { a: a1 } });

    expect(diff).toEqual({ ...none, removed: { a: a0 } });
  });

  it('keeps an update that goes back to the first value as an update', () => {
    const diff = composeDiffs({ ...none, updated: { a: [a0, a1] } }, { ...none, updated: { a: [a1, a0] } });

    expect(diff).toEqual({ ...none, updated: { a: [a0, a0] } });
  });

  it('removes a record that is removed, added again and removed again', () => {
    const diff = composeDiffs(composeDiffs({ ...none, removed: { a: a0 } }, { ...none, added: { a: a1 } }), {
      ...none,
      removed: { a: a1 },
    });

    expect(diff).toEqual({ ...none, removed: { a: a0 } });
  });

  it('treats an id such as __proto__ as any other key', () => {
    const record = { id: '__proto__', start: 0 };
    const diff = composeDiffs(none, { ...none, added: Object.fromEntries([['__proto__', record]]) });

    expect(Object.keys(diff.added)).toEqual(['__proto__']);
  });

  it('keeps an update of a record that the first diff does not have', () => {
    const diff = composeDiffs(none, { ...none, updated: { a: [a0, a1] } });

    expect(diff).toEqual({ ...none, updated: { a: [a0, a1] } });
  });

  it('keeps a removal of a record that the first diff does not have', () => {
    const diff = composeDiffs(none, { ...none, removed: { a: a0 } });

    expect(diff).toEqual({ ...none, removed: { a: a0 } });
  });

  it('updates a record that is removed and then added again', () => {
    const diff = composeDiffs({ ...none, removed: { a: a0 } }, { ...none, added: { a: a1 } });

    expect(diff).toEqual({ ...none, updated: { a: [a0, a1] } });
  });
});
