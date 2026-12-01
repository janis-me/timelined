# timelined

A toolkit for building interactive timelines (video editors, DAWs, animation tools, media players): a framework-free core, a DOM package and thin framework adapters. pnpm monorepo.

## Workspace

Packages defined in `pnpm-workspace.yaml`.

- `packages/core` - `@timelined/core`: Timeline, View, Commands. No DOM code: it compiles without the DOM type library (`lib: ES2023`, `types: []`), so a DOM use fails the type check. `private` until the first release
- `packages/dom` - `@timelined/dom`: turns native input into neutral input events for the core's View and writes state to registered elements. Never creates, reparents or removes an element: it only writes attributes and styles (`transform`, `width`) to elements that an adapter registered. Owns `base.css` (structure only, in `@layer timelined`), which `@timelined/react/base.css` re-exports. `private` until the first release
- `packages/history` - `@timelined/history`: undo and redo as a Plugin, `historyPlugin(options)`, built on the public API of the core only (Transactions, `timeline.apply`, `invertDiff`). `private` until the first release
- `packages/react` - `@timelined/react`: Parts (`Timeline.Root`, ...) and hooks. Re-exports core and dom. React 19 is a peer dependency. `private` until the first release
- `examples/vite-react` - `example-vite-react`: a Vite app that uses `@timelined/react` from the workspace source, for trying things by hand. One page per use case in `src/pages` (basics, video editor, audio, keyframes, rules, snapping lab, styling, player, stress test), chosen by the hash of the address. Each page has a "Try this" list that is also a check by hand. Not built by `pnpm build`, not published
- `packages/tsconfig` - `@timelined/typescript-config`: shared TS configs. `base.json` (no DOM), `dom.json` (adds the DOM library, for packages that touch elements), `node.json` (config files)
- `notes/` - not tracked, only on the maintainer's machine: the design documents (`notes/docs/`), the glossary (`notes/GLOSSARY.md`) and a frozen spike (`notes/spike/`). When it exists, `notes/docs/architecture.md` is the reference for contracts and behavior, and `notes/GLOSSARY.md` is the vocabulary. Do not copy code from the spike

## Toolchain

- Node 26, managed by pnpm: `devEngines.runtime` in the root package.json (`^26.13.0`, `onFail: download`). `pnpm install` downloads it and pins the exact version in the lockfile, and every `pnpm` script runs on it, whatever Node the machine has. `.nvmrc` (26.13) is for CI and for a bare `node` outside pnpm
- pnpm 12.21.0 (`packageManager` in root package.json)
- CI: `.github/workflows/ci.yml` on pull requests and `main`, two parallel jobs: lint (Biome, knip) and TypeScript (build, typecheck, tests). Shared setup in `.github/actions/setup`; actions pinned by commit SHA
- TypeScript 7, strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`). Published packages also set `isolatedDeclarations`, so every export needs an explicit type
- Biome for lint + format + import sort (root `biome.json`: `recommended` plus strict extras, no warnings; a `biome-ignore` always says why)
- Vitest for tests. The root `vitest.config.ts` makes every folder in `packages/` a project, named after the package. It finds every `*.test.ts`: unit tests in `src/**/__tests__/` and integration tests in `tests/`. The core runs in Node. `packages/dom` and `packages/react` have their own `vitest.config.ts` and run in a real browser (Vitest browser mode, Playwright driving the installed Chrome, headless)
- axe-core (dev dependency of `packages/react`, `testing` catalog) checks the ARIA structure of a rendered Timeline in several states, in `tests/accessibility.test.tsx`. It does not check keyboard behavior or announcements; tests do that directly
- `@tanstack/store` is the core's only runtime dependency, pinned to an exact version and imported only in `packages/core/src/reactive.ts`
- Relative imports have no file extension
- tsdown builds published packages to `dist/`. In the workspace a package's `exports` point at `src/`, so nothing needs a build to be used or tested; `publishConfig.exports` points at `dist/`

## Commands

- `pnpm test` - all tests in watch mode. `pnpm test --run` once (what CI runs), `pnpm test --project @timelined/core`, or a path filter (`pnpm test --run packages/core/tests` for integration tests only, `packages/core/src` for unit tests only)
- `pnpm typecheck` - tsc for the root config files and every package
- `pnpm lint` - every linter, warnings fail: `lint:ts` (Biome, `biome ci --error-on-warnings`) and knip. `pnpm lint:fix` applies Biome's fixes (knip's are left to `pnpm knip:fix`, they delete files)
- `pnpm format` / `pnpm check` / `pnpm check:ci` - Biome alone (`:write` variants fix)
- `pnpm knip` - unused files, exports and dependencies (config: root `knip.json`)
- `pnpm build` - build all packages (not the examples)
- `pnpm examples` - start the dev server of every example. Library changes reload without a build

## Conventions

- **Catalogs**: every dependency version lives in a catalog in `pnpm-workspace.yaml` (`catalogMode: strict`). Use `"vitest": "catalog:testing"`, never a literal version. `@types/*` live alongside their runtime package's catalog
- **Workspace deps**: `"@timelined/core": "workspace:*"`
- **Cross-package imports** use `@timelined/*`, never relative paths across packages
- **ESM only** (`"type": "module"`)
- **Classes**: TS `private` / `protected` / `public`, always explicit (Biome `useConsistentMemberAccessibility`), no `#` fields
- **No `console.*`** in package code except `error`, `warn` and `info`
- **Tests first**: no code without a failing test for it. Write a test when you touch its feature, not in bulk ahead of time
- **Unit tests** test one module directly, internals included. They live next to it in `__tests__/`, are named after the source file (`src/time/scale.ts` -> `src/time/__tests__/scale.test.ts`) and import it by relative path
- **Integration tests** test behavior through the public entry. They live in the package's `tests/` folder, are named after a behavior (`tests/transactions.test.ts`) and import only package names (`@timelined/core`), never a path inside `src` (Biome `noRestrictedImports` enforces it). Fixtures and builders in `tests/fixtures/`
- **End-to-end tests** (browser) come later, in `e2e/` as `*.spec.ts`
- **Test style**: one behavior per test, literal expected values, no snapshots, no retries. Spies (`vi.fn`) are fine; `vi.mock` needs a comment that says why passing the dependency in does not work
- **Words**: use the terms of the glossary in names, comments and test names
- **Where a value is written, and how often**: a framework renders from the state of the core, which changes once per input, and `state.time` ten times a second while playing. What follows the pointer or the Clock in every frame (the place of an Item, the pan offset, the Playhead, the text of `Timeline.Time`) is written to registered elements by `@timelined/dom` and never rendered. `@timelined/dom` collects wheel and pointer moves and sends them to the View once per frame. The core throttles nothing

## Do not touch

- `node_modules/`, `dist/`
- `pnpm-lock.yaml` - let pnpm manage it
- `notes/` - only change it when asked

## Working rules

- Package filters: `pnpm --filter @timelined/core <script>`; use `-r` for the whole workspace
- Tests: Vitest, named imports from `vitest`
- Keep this file in sync when you change scripts, packages, catalogs or Node/pnpm versions. Keep it short

## Agent setup

- `AGENTS.md` in the root is the single source of rules. `CLAUDE.md` only imports it
- Skills live in `.agents/skills/<name>/SKILL.md` (Agent Skills standard). `.claude/skills` is a symlink to it
- Zed reads the first match of `.rules`, `.cursorrules`, ..., `AGENTS.md`, `CLAUDE.md` in the project root. Do not add `.rules`, it would shadow `AGENTS.md`
