import { describe, expect, it } from 'vitest';
import { createRegistry, hitOf } from '../registry';

describe('hitOf', () => {
  it('hits nothing for a target that is not a node', () => {
    const root = document.createElement('div');

    expect(hitOf(createRegistry(), root, new EventTarget())).toBeNull();
  });
});
