# timelined

A toolkit for building interactive timelines (video editors, DAWs, animation tools, media players): a framework-free core, a DOM package and thin framework adapters. pnpm monorepo.

## Workspace

Packages defined in `pnpm-workspace.yaml`.

- `packages/core` - `@timelined/core`: Timeline, View, Commands, and the API that Plugins are built on (Preview, `batch`, and open interfaces that packages extend by declaration merging: `ItemOptions`, `ItemTypeDef`, `PluginLists` for lists merged by key). No Plugins, Item options or lists of its own. No DOM code: it compiles without the DOM type library (`lib: ES2023`, `types: []`), so a DOM use fails the type check. `private` until the first release
- `packages/dom` - `@timelined/dom`: turns native input into neutral input events for the core's View and writes state to registered elements. Never creates, reparents or removes an element: it only writes attributes and styles (`transform`, `width`) to elements that an adapter registered. Owns `base.css` (structure and cursors only, in `@layer timelined`), which `@timelined/react/base.css` re-exports. `private` until the first release
- `packages/plugins` - `@timelined/plugins`: every Plugin (selection, focus, editing, grab, playback, snapping, overwrite, history), with the Constraints and snap sources (the `constraints`, `snapSources` and `dragModifiers` lists, and the change types they take; the snapping Plugin is a drag modifier and puts its snap on the Preview, for the snap guide), built on the public API of the core only. It adds the Item options of its Plugins (`selectable`, `movable`, ...) to the core's `ItemOptions` and reads them with their defaults through `itemOptionsOf`. `splitItem` and the `onSplit` of an Item type are here too; the core only gives new ids (`tx.newItemId`). Its own tests are those that need no Preset. `private` until the first release
- `packages/presets` - `@timelined/presets`: Presets, lists of Plugins with their config (`editorPreset`), and nothing else; it depends on plugins. A Plugin, or the default of a Plugin, never goes here. Its tests are the suite of the whole editor: they use `editorPreset` and cover most behavior of the Plugins and the core (a test in plugins cannot import presets, that would be a cycle). `private` until the first release
- `packages/react` - `@timelined/react`: Parts (`Timeline.Root`, ...) and hooks. Re-exports core and dom, plugins as `@timelined/react/plugins` and presets as `@timelined/react/presets` (dependencies, not bundled). React 19 is a peer dependency. `private` until the first release
- `apps/examples` - `examples`: a TanStack Start app that uses `@timelined/react` from the workspace source, for trying things by hand. One page per use case in `src/pages` (basics, video editor, audio, keyframes, rules, snapping lab, styling, player, stress test), listed in `src/examples.ts` and routed at `/<slug>` by `src/routes/$example.tsx` (client-only: the pages use `document` during render). Each page has a "Try this" list that is also a check by hand. Not built by `pnpm build`, not published
- `apps/docs` - `docs`: the site, Fumadocs on TanStack Start, prerendered to static files (`dist/client`). The landing page is `/` (`src/routes/index.tsx`, in the `HomeLayout` of fumadocs), the docs are at `/docs`; both layouts take `baseOptions()` of `src/lib/layout.shared.tsx` (nav, GitHub), and `homeOptions()` adds the docs link and the width of the docs layout (`97rem`, so the logo does not move) for pages outside the docs. The logo and the favicon are `public/favicon.svg`. A URL without a page renders `NotFound` (`defaultNotFoundComponent` in `src/router.tsx`); `src/start.ts` answers `/404` and `/docs/404` with status 200, so the prerender writes `404.html` and `docs/404.html`, and the host serves the closest one with status 404 (each hydrates only below its own folder, so keep both). Other pages are plain routes; code for them goes in an `.mdx` file in `content/` outside `content/docs` (like `content/home/*.mdx`, which can `<include>` a demo), imported as a component, so it gets the code blocks of the docs (Shiki, Twoslash). The landing page parts are in `src/components/home/`: the `Showreel` (a live Timeline that plays a chapter per feature with the Playhead in the middle; its Items, chapters, speeds and looks in `showreel-data.ts`, its CSS and the `data-look` looks in `src/styles.css`), `Showcase` (title, text and code or a demo) and `TimeModelsDemo`. `src/bezier-editor/` is a bezier editor for keyframes (framework-free math in `math.ts`, the item components `BezierKeyframe` and `BezierCurve` with the `BezierEditor` context in `editor.tsx`, its CSS in `src/styles.css`), meant to become a Plugin; a handle's `dt` is a share of the time to the neighbour. `src/lib/demo-clock.ts` is a Clock with speed changes and a loop, for the showreel and the 404; `useAutoplay` plays it unless reduced motion is asked for; `useEveryFrame` writes what follows the time to elements (the follow, the look and the speed of the showreel). Docs pages are `content/docs/**/*.mdx` (sidebar from folders and `meta.json`), loaded by `src/lib/source.ts` (`fumadocs-mdx/macro`, `dir` relative to `apps/docs`, literals only, `baseUrl` is `docsRoute` of `src/lib/site.ts`) and routed by `src/routes/docs/$.tsx`. A link between docs pages is absolute (`/docs/plugins`). Links of fumadocs go through `src/components/link.tsx` (`to="/docs/$"` with `_splat`). The page tree is built in render, never with `serializePageTree()` (it imports `react-dom/server`, and there is no server). For agents: `/llms.txt`, `/llms-full.txt` and `<page>.md` (`src/lib/agents.ts`), listed for the prerender in `vite.config.ts`. The meta tags of a page come from `pageHead` (`src/lib/meta.ts`), with an Open Graph image: `src/lib/og.tsx` renders `src/components/og-card.tsx` with Takumi (`takumi-js`) at `/og/home.png` and `/og/docs/<slug>.png`. The prerender writes every response as text, which breaks a PNG, so the `binaryFiles` plugin of `vite.config.ts` writes the images from the built server after it. Search runs in the browser on `/search.json`, loaded when it opens. The MDX plugins are set in `vite.config.ts` (build only): a code block with `twoslash` in its meta is type checked, `<auto-type-table cwd path="../../packages/..." name="..." />` renders the props of a type from its source. Site URL and repository in `src/lib/site.ts` (also in `vite.config.ts` for the sitemap and in `public/robots.txt`); It is hosted as a Cloudflare Worker with static assets only, no code (`wrangler.jsonc`: `dist/client`, `not_found_handling: "404-page"`, `html_handling: "drop-trailing-slash"` so `docs/x/index.html` is served at `/docs/x` as the links have it, the custom domain `timelined.dev`, which also serves the previews on its subdomains, so `workers.dev` is off); `public/_headers` sets the content types. Demos are React components in `src/demos/` that use the packages from the workspace source, made available to MDX in `src/components/mdx.tsx`; a page shows one in a `Demo` and `Code` tab, the code from `<include>` of the `// #region plugins` of the same file. A Plugin page demo has only that Plugin and the ones it needs (`DemoTimeline` renders the Playhead only with `playhead`), with its options in `Controls` (`src/demos/controls.tsx`: `Switch`, `Slider`, `Select`). The theme is the `--color-fd-*` tokens in `src/styles.css`, which the demos use too. "Last updated" comes from `git log`, so the build needs the full history (`fetch-depth: 0`). Not built by `pnpm build`, not published
- `src/routeTree.gen.ts` of both apps is generated by the TanStack Router plugin on `dev` and `build`, tracked, never edited (Biome skips it)
- `packages/tsconfig` - `@timelined/typescript-config`: shared TS configs. `base.json` (no DOM), `dom.json` (adds the DOM library, for packages that touch elements), `node.json` (config files)
- `notes/` - not tracked, only on the maintainer's machine: the design documents (`notes/docs/`), the glossary (`notes/GLOSSARY.md`) and a frozen spike (`notes/spike/`). When it exists, `notes/docs/architecture.md` is the reference for contracts and behavior, and `notes/GLOSSARY.md` is the vocabulary. Do not copy code from the spike

## Toolchain

- Node 26, managed by pnpm: `devEngines.runtime` in the root package.json (`^26.13.0`, `onFail: download`). `pnpm install` downloads it and pins the exact version in the lockfile, and every `pnpm` script runs on it, whatever Node the machine has. `.nvmrc` (26.13) is for CI and for a bare `node` outside pnpm
- pnpm 12.21.0 (`packageManager` in root package.json)
- CI: `.github/workflows/ci.yml` on pull requests and `main`, parallel jobs for lint, knip, typecheck, tests and build (packages and docs, the docs uploaded as an artifact). `CI OK` passes when all of them pass. After it, the docs from the artifact are deployed: on `main` with `wrangler deploy` (environment `production`), only while the commit is still the head of main, so an older commit never replaces a newer one; on a pull request of this repository as a version with the alias `pr-<number>` (served at a subdomain of `timelined.dev`; the step reads its URL from the output file of wrangler, `WRANGLER_OUTPUT_FILE_PATH`), whose URL is commented on the pull request and is the URL of its deployment (environment `preview`). Both environments have the secret `CLOUDFLARE_API_TOKEN`. `.github/workflows/pr-title.yml` checks that the title of a pull request is a Conventional Commit, as squash merges make it the commit on main. The ruleset of main requires `CI OK`, `Conventional Commit title` and a deployment to `preview`. Shared setup in `.github/actions/setup`; actions pinned by commit SHA
- TypeScript 7, strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`). Published packages also set `isolatedDeclarations`, so every export needs an explicit type
- Biome for lint + format + import sort (root `biome.json`: `recommended` plus strict extras, no warnings; a `biome-ignore` always says why)
- Vitest for tests. The root `vitest.config.ts` makes every folder in `packages/` a project, named after the package. It finds every `*.test.ts`: unit tests in `src/**/__tests__/` and integration tests in `tests/`. The core runs in Node. `packages/dom` and `packages/react` have their own `vitest.config.ts` and run in a real browser (Vitest browser mode, Playwright driving the installed Chrome, headless)
- axe-core (dev dependency of `packages/react`, `testing` catalog) checks the ARIA structure of a rendered Timeline in several states, in `tests/accessibility.test.tsx`. It does not check keyboard behavior or announcements; tests do that directly
- `@tanstack/store` is the core's only runtime dependency, pinned to an exact version and imported only in `packages/core/src/reactive.ts`
- Relative imports have no file extension
- tsdown builds published packages to `dist/`. In the workspace a package's `exports` point at `src/`, so nothing needs a build to be used or tested; `publishConfig.exports` points at `dist/`

## Commands

- `pnpm test` - all tests in watch mode. `pnpm test --run` once (what CI runs), `pnpm test --project @timelined/core`, or a path filter (`pnpm test --run packages/core/tests` for integration tests only, `packages/core/src` for unit tests only)
- `pnpm test:coverage` - all tests once, with coverage of `packages/*/src`. It fails when a package is below its thresholds in the root `vitest.config.ts`, which are what it has now: raise them when coverage goes up, never lower them
- `pnpm typecheck` - tsc for the root config files and every package
- `pnpm lint` - every linter, warnings fail: `lint:ts` (Biome, `biome ci --error-on-warnings`) and knip. `pnpm lint:fix` applies Biome's fixes (knip's are left to `pnpm knip:fix`, they delete files)
- `pnpm format` / `pnpm check` / `pnpm check:ci` - Biome alone (`:write` variants fix)
- `pnpm knip` - unused files, exports and dependencies (config: root `knip.json`)
- `pnpm build` - build all packages (not the apps)
- `pnpm examples` - start the dev server of the examples. Library changes reload without a build
- `pnpm docs` - start the dev server of the docs. `pnpm --filter docs build` prerenders the static site to `apps/docs/dist/client`

## Conventions

- **Catalogs**: every dependency version lives in a catalog in `pnpm-workspace.yaml` (`catalogMode: strict`). Use `"vitest": "catalog:testing"`, never a literal version. `@types/*` live alongside their runtime package's catalog. Only the apps use the `tanstack` (TanStack Start and Router, the React plugin of Vite) and `docs` (Fumadocs) catalogs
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
