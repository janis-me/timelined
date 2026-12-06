# Changelog

## v0.0.0...v0.1.0

[compare changes](https://github.com/janis-me/timelined/compare/57cd24c5d7aebfd9cb9a21d90fd044dfd7c23ddb...v0.1.0)

### 🚀 Enhancements

- Package outlines and core ([28d1aba](https://github.com/janis-me/timelined/commit/28d1aba))
- **dom:** Position items, lanes and base.css ([b309722](https://github.com/janis-me/timelined/commit/b309722))
- **dom:** Move item elements when a transaction changes them ([48c3683](https://github.com/janis-me/timelined/commit/48c3683))
- **dom:** Leave a click on a native control inside a lane to the control ([3eb884d](https://github.com/janis-me/timelined/commit/3eb884d))
- **dom:** Item elements follow the viewport ([27e497f](https://github.com/janis-me/timelined/commit/27e497f))
- **dom:** Wheel pans, and a wheel with Ctrl or Meta zooms at the pointer ([9b32260](https://github.com/janis-me/timelined/commit/9b32260))
- **dom:** Position tick elements ([5149c5b](https://github.com/janis-me/timelined/commit/5149c5b))
- **dom:** Base.css for the ruler and its ticks ([4a143a6](https://github.com/janis-me/timelined/commit/4a143a6))
- **dom:** A drag with the middle button pans ([1e611e9](https://github.com/janis-me/timelined/commit/1e611e9))
- **dom:** Report to the view whether a lane is near the screen ([4e95b72](https://github.com/janis-me/timelined/commit/4e95b72))
- **dom:** Content elements that a pan moves ([a69e339](https://github.com/janis-me/timelined/commit/a69e339))
- **core:** PxToTime, and a click on the Ruler that seeks ([32eeb54](https://github.com/janis-me/timelined/commit/32eeb54))
- **dom:** Measure the width of the view from its lanes ([4f3a6d5](https://github.com/janis-me/timelined/commit/4f3a6d5))
- **dom:** A playhead element, and a click on the ruler that seeks ([81ffb76](https://github.com/janis-me/timelined/commit/81ffb76))
- **dom:** Keys pressed on an item element reach the bindings ([7a07ab7](https://github.com/janis-me/timelined/commit/7a07ab7))
- A drag on the ruler moves the clock with the pointer ([a03bcfb](https://github.com/janis-me/timelined/commit/a03bcfb))
- **dom:** The focus of the browser follows the focus of the timeline ([6d29a84](https://github.com/janis-me/timelined/commit/6d29a84))
- The text of Timeline.Time is written in every frame while playing ([8577f94](https://github.com/janis-me/timelined/commit/8577f94))
- **core:** A Gesture that previews a move, and a drag on an Item ([42fb200](https://github.com/janis-me/timelined/commit/42fb200))
- **dom:** A drag on an Item moves it ([e755258](https://github.com/janis-me/timelined/commit/e755258))
- **dom:** Keys reach a Timeline that is in use, or its key target ([dc63f1f](https://github.com/janis-me/timelined/commit/dc63f1f))
- A drag on a resize handle resizes the selected items ([8802007](https://github.com/janis-me/timelined/commit/8802007))
- Holding the Mod key during a drag turns snapping around ([6e5dc7f](https://github.com/janis-me/timelined/commit/6e5dc7f))
- A snap guide at the time that a drag snapped to ([1d5f34d](https://github.com/janis-me/timelined/commit/1d5f34d))
- Bindings for places on the keyboard, and keys that work on every layout ([da6eb70](https://github.com/janis-me/timelined/commit/da6eb70))
- Key steps from the grid or the TimeModel, and a nudge Command ([fdcdaa0](https://github.com/janis-me/timelined/commit/fdcdaa0))
- A grab mode for moving and resizing items with keys ([7d996a1](https://github.com/janis-me/timelined/commit/7d996a1))
- Announcements for screen readers while keys edit items ([d86ffb3](https://github.com/janis-me/timelined/commit/d86ffb3))
- Item options at four levels, and Item types with onSplit ([1e7a3c9](https://github.com/janis-me/timelined/commit/1e7a3c9))
- Multi-select with Mod-click, Shift-click and Shift with the arrow keys ([d211651](https://github.com/janis-me/timelined/commit/d211651))
- **dom:** Data-overlap, and selected Items above the others ([50ae760](https://github.com/janis-me/timelined/commit/50ae760))
- **core:** ⚠️ Input of a left-out Plugin does nothing, and no commands option ([bdaa490](https://github.com/janis-me/timelined/commit/bdaa490))
- Item options follow the config at once in the adapters ([74c4e96](https://github.com/janis-me/timelined/commit/74c4e96))
- The Preview of a Gesture runs the beforeCommit hooks ([4e75648](https://github.com/janis-me/timelined/commit/4e75648))
- **core:** One state.preview, made in the call that changes the Gesture or its Items ([10b7284](https://github.com/janis-me/timelined/commit/10b7284))
- **core:** SetPreview and commitPreview show and commit any change ([34bc366](https://github.com/janis-me/timelined/commit/34bc366))
- **core:** The editing and grab Plugins edit through setPreview, and the Gesture leaves the core ([41b7229](https://github.com/janis-me/timelined/commit/41b7229))
- **core:** A Preview claims a Key mode, and the grab Plugin cancels with cancelGrab ([1d04f21](https://github.com/janis-me/timelined/commit/1d04f21))
- **core:** A Timeline adds no Plugins by itself, and editorPreset gives the usual list ([4a5350d](https://github.com/janis-me/timelined/commit/4a5350d))
- **core:** Timeline.commands is typed from the list of Plugins ([969a20e](https://github.com/janis-me/timelined/commit/969a20e))
- ⚠️ Let Plugins give the attributes of an Item ([#85](https://github.com/janis-me/timelined/pull/85))
- **core:** Tell whether an Item overlaps another ([#90](https://github.com/janis-me/timelined/pull/90))
- **dom:** Pan the View while a drag is near an edge ([#95](https://github.com/janis-me/timelined/pull/95))
- Zoom to fit, and the Navigator as the scrollbar of the View ([#96](https://github.com/janis-me/timelined/pull/96))

### 🔥 Performance

- **dom:** Write only the elements whose state changed ([a12db78](https://github.com/janis-me/timelined/commit/a12db78))

### 🩹 Fixes

- **dom:** Count the margin of a lane from what scrolls the timeline ([7bead53](https://github.com/janis-me/timelined/commit/7bead53))
- **dom:** A hidden playhead does not make the page wider ([eadb047](https://github.com/janis-me/timelined/commit/eadb047))
- **core:** The plus key, held keys and the bindings function ([43054ed](https://github.com/janis-me/timelined/commit/43054ed))
- **dom:** Lanes and the ruler clip, so the browser cannot scroll them ([4c8dfc5](https://github.com/janis-me/timelined/commit/4c8dfc5))
- **dom:** Leave system shortcuts and composed text to the browser ([ab3db00](https://github.com/janis-me/timelined/commit/ab3db00))
- **dom:** Base.css places the parts over the lanes without margins ([570989b](https://github.com/janis-me/timelined/commit/570989b))
- A Span of no duration overlaps nothing, and a failed split leaves its Item ([567a307](https://github.com/janis-me/timelined/commit/567a307))
- **dom:** An Item that is removed while its element is registered loses data-overlap ([97c20f0](https://github.com/janis-me/timelined/commit/97c20f0))
- **dom:** A key goes to the Timelines whose key target has it ([e36c583](https://github.com/janis-me/timelined/commit/e36c583))
- ⚠️ Close the known gaps and tidy the API for the MVP ([#92](https://github.com/janis-me/timelined/pull/92))
- Address the review comments of the stack ([#93](https://github.com/janis-me/timelined/pull/93))
- **a11y:** Say which Track rows are expanded, and multi-select only when it exists ([#97](https://github.com/janis-me/timelined/pull/97))
- ⚠️ Playback bounds and pause on press, snap guide, zoom renders ([#98](https://github.com/janis-me/timelined/pull/98))
- Undo setups on the last unmount, and cancel text drags in Items ([#103](https://github.com/janis-me/timelined/pull/103))

### 💅 Refactors

- **core:** Subscribe returns the function that stops the listener ([df88b59](https://github.com/janis-me/timelined/commit/df88b59))
- **dom:** A registry, a writer and one module per kind of input ([19c42e6](https://github.com/janis-me/timelined/commit/19c42e6))
- ⚠️ Clean up the API, the code and the docs before the documentation ([#80](https://github.com/janis-me/timelined/pull/80))
- ⚠️ Move every Plugin into @timelined/presets ([#84](https://github.com/janis-me/timelined/pull/84))
- ⚠️ Move splitItem and onSplit into @timelined/presets ([#87](https://github.com/janis-me/timelined/pull/87))
- ⚠️ Lists of Plugins in the core, Constraints in presets ([#88](https://github.com/janis-me/timelined/pull/88))
- ⚠️ Move snapping from the View into the snapping Plugin ([#89](https://github.com/janis-me/timelined/pull/89))
- ⚠️ Move the Plugins to @timelined/plugins ([#100](https://github.com/janis-me/timelined/pull/100))

### 🏡 Chore

- Stricter checks for types, coverage, dependencies and packages ([#101](https://github.com/janis-me/timelined/pull/101))
- Prepare the packages for their first release ([#110](https://github.com/janis-me/timelined/pull/110))

### ✅ Tests

- **dom:** Lane visibility polls for a change instead of waiting two frames ([3d2785e](https://github.com/janis-me/timelined/commit/3d2785e))
- An Item that changes its lane keeps the focus of the browser ([7e2e45d](https://github.com/janis-me/timelined/commit/7e2e45d))
- Cover the packages to 99% and raise the thresholds ([#102](https://github.com/janis-me/timelined/pull/102))

### 🤖 CI

- Run the checks in parallel and deploy the docs to Cloudflare ([#108](https://github.com/janis-me/timelined/pull/108))

#### ⚠️ Breaking Changes

- **core:** ⚠️ Input of a left-out Plugin does nothing, and no commands option ([bdaa490](https://github.com/janis-me/timelined/commit/bdaa490))
- ⚠️ Let Plugins give the attributes of an Item ([#85](https://github.com/janis-me/timelined/pull/85))
- ⚠️ Close the known gaps and tidy the API for the MVP ([#92](https://github.com/janis-me/timelined/pull/92))
- ⚠️ Playback bounds and pause on press, snap guide, zoom renders ([#98](https://github.com/janis-me/timelined/pull/98))
- ⚠️ Clean up the API, the code and the docs before the documentation ([#80](https://github.com/janis-me/timelined/pull/80))
- ⚠️ Move every Plugin into @timelined/presets ([#84](https://github.com/janis-me/timelined/pull/84))
- ⚠️ Move splitItem and onSplit into @timelined/presets ([#87](https://github.com/janis-me/timelined/pull/87))
- ⚠️ Lists of Plugins in the core, Constraints in presets ([#88](https://github.com/janis-me/timelined/pull/88))
- ⚠️ Move snapping from the View into the snapping Plugin ([#89](https://github.com/janis-me/timelined/pull/89))
- ⚠️ Move the Plugins to @timelined/plugins ([#100](https://github.com/janis-me/timelined/pull/100))

### ❤️ Contributors

- Janis Jansen ([@janis-me](https://github.com/janis-me))
