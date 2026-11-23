---
name: write-vitest-test
description: Writes Vitest tests in this repo's style. Use when adding tests for new code or when asked to write tests.
---

# Write a Vitest test

- Write the test first and see it fail on its assertion, then write the code
- Unit test (one module, internals included): `src/time/scale.ts` -> `src/time/__tests__/scale.test.ts`, imports the module by relative path
- Integration test (behavior through the public entry): `packages/<name>/tests/<behavior>.test.ts`, imports only the package name (`@timelined/core`), never a path inside `src`. Fixtures and builders in `tests/fixtures/`
- Name a test by condition and outcome, in glossary terms: "a drag that ends where it started commits nothing". No "should", "correctly" or "works"
- Expected values are literals, never computed the way the code computes them
- Import from `vitest`: `describe`, `it`, `expect`, `vi`
- One behavior per `it`, grouped with `describe`
- Spies (`vi.fn`) are fine. Pass dependencies in instead of `vi.mock`; if `vi.mock` is needed, say why in a comment
- Async errors: `await expect(promise).rejects.toThrow(...)`
- No snapshots, no retries

Run the file to confirm green before reporting done: `pnpm vitest run <path>`
