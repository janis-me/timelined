---
name: write-vitest-test
description: Writes Vitest tests in this repo's style. Use when adding tests for new code or when asked to write tests.
---

# Write a Vitest test

- Put tests in the package's `tests/` folder: `src/foo.ts` -> `tests/foo.test.ts`, fixtures in `tests/fixtures/`
- Import from `vitest`: `describe`, `it`, `expect`, `vi`
- One behavior per `it`, grouped with `describe`
- Mock with `vi.mock`, never `jest.mock`
- Async errors: `await expect(promise).rejects.toThrow(...)`
- No snapshots unless the output is genuinely stable

Run the file to confirm green before reporting done: `pnpm vitest run <path>`
