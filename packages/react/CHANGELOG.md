# Changelog

## v0.0.0...v0.1.0

[compare changes](https://github.com/janis-me/timelined/compare/57cd24c5d7aebfd9cb9a21d90fd044dfd7c23ddb...v0.1.0)

### 🚀 Enhancements

- Package outlines and core ([28d1aba](https://github.com/janis-me/timelined/commit/28d1aba))
- **core:** Viewport, item geometry and track rows ([a931d47](https://github.com/janis-me/timelined/commit/a931d47))
- **react:** Tracks, Track, TrackHeader, Lane and item components ([b067b8c](https://github.com/janis-me/timelined/commit/b067b8c))
- **react:** The provider passes its options to the timeline after every render ([ad9de9c](https://github.com/janis-me/timelined/commit/ad9de9c))
- **react:** UseView, useViewport and zoom limits on Root ([cc7d6e1](https://github.com/janis-me/timelined/commit/cc7d6e1))
- **react:** UseCreateView, a view prop and a controlled viewport on Root ([3534a12](https://github.com/janis-me/timelined/commit/3534a12))
- **react:** UseCreateTimeline and useCreateView get the options of every render ([739b380](https://github.com/janis-me/timelined/commit/739b380))
- **dom:** Report to the view whether a lane is near the screen ([4e95b72](https://github.com/janis-me/timelined/commit/4e95b72))
- **react:** Ruler, Tick and useTicks ([dba4ef7](https://github.com/janis-me/timelined/commit/dba4ef7))
- **react:** Overscan and tick distances on Root ([da605a9](https://github.com/janis-me/timelined/commit/da605a9))
- **react:** The Root takes a View or View options, and useViewport takes a View ([98539cf](https://github.com/janis-me/timelined/commit/98539cf))
- **react:** Lane-content and ruler-content ([d3554d9](https://github.com/janis-me/timelined/commit/d3554d9))
- **react:** Playhead, Time, useTime and usePlaying ([433d078](https://github.com/janis-me/timelined/commit/433d078))
- A drag on the ruler moves the clock with the pointer ([a03bcfb](https://github.com/janis-me/timelined/commit/a03bcfb))
- The text of Timeline.Time is written in every frame while playing ([8577f94](https://github.com/janis-me/timelined/commit/8577f94))
- **dom:** A drag on an Item moves it ([e755258](https://github.com/janis-me/timelined/commit/e755258))
- **react:** The keyTarget prop of Timeline.Root ([af8c806](https://github.com/janis-me/timelined/commit/af8c806))
- A drag on a resize handle resizes the selected items ([8802007](https://github.com/janis-me/timelined/commit/8802007))
- **core:** Snapping for drags, with snap sources and view options ([002beb4](https://github.com/janis-me/timelined/commit/002beb4))
- A snap guide at the time that a drag snapped to ([1d5f34d](https://github.com/janis-me/timelined/commit/1d5f34d))
- Key steps from the grid or the TimeModel, and a nudge Command ([fdcdaa0](https://github.com/janis-me/timelined/commit/fdcdaa0))
- A grab mode for moving and resizing items with keys ([7d996a1](https://github.com/janis-me/timelined/commit/7d996a1))
- Announcements for screen readers while keys edit items ([d86ffb3](https://github.com/janis-me/timelined/commit/d86ffb3))
- ⚠️ A split Command, the createId option and the S key ([0ae2a38](https://github.com/janis-me/timelined/commit/0ae2a38))
- Item options at four levels, and Item types with onSplit ([1e7a3c9](https://github.com/janis-me/timelined/commit/1e7a3c9))
- Multi-select with Mod-click, Shift-click and Shift with the arrow keys ([d211651](https://github.com/janis-me/timelined/commit/d211651))
- **core:** Plugins, timeline.use, timeline.mount and state.config ([435cdfe](https://github.com/janis-me/timelined/commit/435cdfe))
- Item options follow the config at once in the adapters ([74c4e96](https://github.com/janis-me/timelined/commit/74c4e96))
- The Preview of a Gesture runs the beforeCommit hooks ([4e75648](https://github.com/janis-me/timelined/commit/4e75648))
- **core:** ⚠️ One way to add a beforeCommit hook, through a Plugin ([852227f](https://github.com/janis-me/timelined/commit/852227f))
- **react:** UsePreviewItem, for content that follows a drag ([7b9eec9](https://github.com/janis-me/timelined/commit/7b9eec9))
- **react:** The Parts forward a ref to their element ([12040a1](https://github.com/janis-me/timelined/commit/12040a1))
- **core:** One state.preview, made in the call that changes the Gesture or its Items ([10b7284](https://github.com/janis-me/timelined/commit/10b7284))
- **core:** The editing and grab Plugins edit through setPreview, and the Gesture leaves the core ([41b7229](https://github.com/janis-me/timelined/commit/41b7229))
- **core:** A Timeline adds no Plugins by itself, and editorPreset gives the usual list ([4a5350d](https://github.com/janis-me/timelined/commit/4a5350d))
- **core:** Timeline.commands is typed from the list of Plugins ([969a20e](https://github.com/janis-me/timelined/commit/969a20e))
- ⚠️ Let Plugins give the attributes of an Item ([#85](https://github.com/janis-me/timelined/pull/85))
- **core:** ⚠️ Keep the View in pan bounds, from time 0 by default ([#94](https://github.com/janis-me/timelined/pull/94))
- Zoom to fit, and the Navigator as the scrollbar of the View ([#96](https://github.com/janis-me/timelined/pull/96))

### 🔥 Performance

- **react:** An Item component renders again only when its Item changes ([3a52d2a](https://github.com/janis-me/timelined/commit/3a52d2a))

### 🩹 Fixes

- **dom:** Lanes and the ruler clip, so the browser cannot scroll them ([4c8dfc5](https://github.com/janis-me/timelined/commit/4c8dfc5))
- **dom:** Base.css places the parts over the lanes without margins ([570989b](https://github.com/janis-me/timelined/commit/570989b))
- **react:** Timeline.Root throws when it gets another Timeline ([b27a43e](https://github.com/janis-me/timelined/commit/b27a43e))
- **react:** A ResizeHandle follows the item options of its Track ([05d6049](https://github.com/janis-me/timelined/commit/05d6049))
- ⚠️ Close the known gaps and tidy the API for the MVP ([#92](https://github.com/janis-me/timelined/pull/92))
- **a11y:** Say which Track rows are expanded, and multi-select only when it exists ([#97](https://github.com/janis-me/timelined/pull/97))
- ⚠️ Playback bounds and pause on press, snap guide, zoom renders ([#98](https://github.com/janis-me/timelined/pull/98))

### 💅 Refactors

- **core:** Subscribe returns the function that stops the listener ([df88b59](https://github.com/janis-me/timelined/commit/df88b59))
- **core:** DefaultViewport in place of defaultStart and defaultZoom ([d23bab9](https://github.com/janis-me/timelined/commit/d23bab9))
- **core:** One rule for which Items take a change, and fixed comments ([7afeb6d](https://github.com/janis-me/timelined/commit/7afeb6d))
- ⚠️ Clean up the API, the code and the docs before the documentation ([#80](https://github.com/janis-me/timelined/pull/80))
- ⚠️ Move every Plugin into @timelined/presets ([#84](https://github.com/janis-me/timelined/pull/84))
- ⚠️ Lists of Plugins in the core, Constraints in presets ([#88](https://github.com/janis-me/timelined/pull/88))
- ⚠️ Move snapping from the View into the snapping Plugin ([#89](https://github.com/janis-me/timelined/pull/89))
- ⚠️ Move the Plugins to @timelined/plugins ([#100](https://github.com/janis-me/timelined/pull/100))

### 🏡 Chore

- Stricter checks for types, coverage, dependencies and packages ([#101](https://github.com/janis-me/timelined/pull/101))
- Prepare the packages for their first release ([#110](https://github.com/janis-me/timelined/pull/110))

### ✅ Tests

- **react:** Elements follow transactions ([6ceff54](https://github.com/janis-me/timelined/commit/6ceff54))
- An Item that changes its lane keeps the focus of the browser ([7e2e45d](https://github.com/janis-me/timelined/commit/7e2e45d))
- **react:** Axe-core checks the ARIA structure of a Timeline in several states ([a88c256](https://github.com/janis-me/timelined/commit/a88c256))
- Cover the packages to 99% and raise the thresholds ([#102](https://github.com/janis-me/timelined/pull/102))

#### ⚠️ Breaking Changes

- ⚠️ A split Command, the createId option and the S key ([0ae2a38](https://github.com/janis-me/timelined/commit/0ae2a38))
- **core:** ⚠️ One way to add a beforeCommit hook, through a Plugin ([852227f](https://github.com/janis-me/timelined/commit/852227f))
- ⚠️ Let Plugins give the attributes of an Item ([#85](https://github.com/janis-me/timelined/pull/85))
- **core:** ⚠️ Keep the View in pan bounds, from time 0 by default ([#94](https://github.com/janis-me/timelined/pull/94))
- ⚠️ Close the known gaps and tidy the API for the MVP ([#92](https://github.com/janis-me/timelined/pull/92))
- ⚠️ Playback bounds and pause on press, snap guide, zoom renders ([#98](https://github.com/janis-me/timelined/pull/98))
- ⚠️ Clean up the API, the code and the docs before the documentation ([#80](https://github.com/janis-me/timelined/pull/80))
- ⚠️ Move every Plugin into @timelined/presets ([#84](https://github.com/janis-me/timelined/pull/84))
- ⚠️ Lists of Plugins in the core, Constraints in presets ([#88](https://github.com/janis-me/timelined/pull/88))
- ⚠️ Move snapping from the View into the snapping Plugin ([#89](https://github.com/janis-me/timelined/pull/89))
- ⚠️ Move the Plugins to @timelined/plugins ([#100](https://github.com/janis-me/timelined/pull/100))

### ❤️ Contributors

- Janis Jansen ([@janis-me](https://github.com/janis-me))
