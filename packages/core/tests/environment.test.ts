import { describe, expect, it } from 'vitest';

describe('the core test environment', () => {
  it('has no DOM, because the core must run without one', () => {
    expect('document' in globalThis).toBe(false);
    expect('window' in globalThis).toBe(false);
  });

  it('loads the package entry', async () => {
    const core = await import('@timelined/core');

    expect(core).toBeTypeOf('object');
  });
});
