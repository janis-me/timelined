<p align="center">
  <a href="https://timelined.dev">
    <img src="https://timelined.dev/favicon.svg" alt="timelined" width="88" height="100" />
  </a>
</p>

<h1 align="center">timelined</h1>

<p align="center">
  Customizable, interactive timelines for your video editor, DAW, media player...
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@timelined/react"><img alt="npm version" src="https://img.shields.io/npm/v/@timelined/react" /></a>
  <a href="https://bundlejs.com/?q=@timelined/react"><img alt="bundle size" src="https://img.shields.io/bundlejs/size/@timelined/react" /></a>
  <a href="https://github.com/janis-me/timelined/actions/workflows/ci.yml"><img alt="CI status" src="https://img.shields.io/github/actions/workflow/status/janis-me/timelined/ci.yml?branch=main&label=CI" /></a>
  <a href="https://github.com/janis-me/timelined/blob/main/LICENSE"><img alt="license" src="https://img.shields.io/github/license/janis-me/timelined" /></a>
</p>

<p align="center">
  <a href="https://timelined.dev/docs">Docs</a> ·
  <a href="https://timelined.dev/docs/getting-started">Getting started</a> ·
  <a href="https://timelined.dev/docs/plugins">Plugins</a>
</p>

## Features

- **Framework-agnostic**. You can use the core in any framework, + first-class react integration
- **Customizable**. Either fully unstyled or using our base CSS. everything is composable and customizable. You choose the blocks your timelines need
- **Plugin architecture**. You can choose the core features you need like keyboard bindings, snapping, edits, history, dynamic time...
- **Custom state handling**: Allows controlled or uncontrolled state, custom handlers, hooks, react context to opt into...
- **Accessible**: True a11y testing still tbd, but we've put a lot of effort into making everything keyboard-navigable, screen-reader compatible etc.

## Quick start

```sh
pnpm add @timelined/react
```

```tsx
import "@timelined/react/base.css";
import { Timeline } from "@timelined/react";
import { editorPreset } from "@timelined/react/presets";

const plugins = editorPreset();
const tracks = [{ id: "video" }];
const items = [{ id: "intro", trackId: "video", start: 0, duration: 1500 }];

export function Editor() {
  return (
    <Timeline.Provider
      defaultTracks={tracks}
      defaultItems={items}
      plugins={plugins}
    >
      <Timeline.Root>
        <Timeline.Ruler />
        <Timeline.Tracks>
          {() => (
            <Timeline.Track>
              <Timeline.TrackLane />
            </Timeline.Track>
          )}
        </Timeline.Tracks>
        <Timeline.Playhead />
      </Timeline.Root>
    </Timeline.Provider>
  );
}
```

Give the Ruler and the Tracks a height in your CSS, and you can select, drag, snap and play. [Getting started](https://timelined.dev/docs/getting-started) adds the styles and Item components with resize handles.

## Packages

| Package                                                                  | What it is                                                                              |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| [`@timelined/react`](https://www.npmjs.com/package/@timelined/react)     | Parts and hooks for React. Re-exports the packages below.                               |
| [`@timelined/core`](https://www.npmjs.com/package/@timelined/core)       | The Timeline, the View, the Commands and the API for Plugins. No DOM.                   |
| [`@timelined/dom`](https://www.npmjs.com/package/@timelined/dom)         | Turns pointer, wheel and key input into input events, and writes positions to elements. |
| [`@timelined/plugins`](https://www.npmjs.com/package/@timelined/plugins) | The Plugins, from selection to undo.                                                    |
| [`@timelined/presets`](https://www.npmjs.com/package/@timelined/presets) | Lists of Plugins with their config, such as `editorPreset`.                             |

## License

[MIT](https://github.com/janis-me/timelined/blob/main/LICENSE)
