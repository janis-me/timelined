import type { KeyMode } from '@timelined/core';

/**
 * The grab mode: on while the Preview claims it, which a grab with keys does. It has the keys while it is on. A grab
 * Plugin of the app turns it on the same way, with `keyMode: grabMode` in its `setPreview`.
 */
export const grabMode: KeyMode = {
  active: ({ timeline }) => timeline.state.preview.get()?.keyMode === grabMode,
  exclusive: true,
};
