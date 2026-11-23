import { describe, expect, it } from 'vitest';

describe('the core test environment', () => {
  it('has no DOM globals', () => {
    expect('document' in globalThis).toBe(false);
    expect('window' in globalThis).toBe(false);
  });
});
