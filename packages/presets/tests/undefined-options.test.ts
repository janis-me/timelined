import { createTimeline } from '@timelined/core';
import { boundsConstraint, durationConstraint, selectionPlugin, snappingPlugin } from '@timelined/plugins';
import { editorPreset } from '@timelined/presets';
import { describe, expect, it } from 'vitest';

// With `exactOptionalPropertyTypes`, an option that is missing and one set to `undefined` are different types. An app
// passes `undefined` for an option it leaves out, as a React prop does: every option that is a value takes it. The
// callbacks are methods, which keeps the types of a Timeline of a narrower Item assignable to those of any Item.
describe('an option set to undefined', () => {
  it('is the same as a missing one, for the options of the Timeline, the Plugins and the Constraints', () => {
    const timeline = createTimeline({
      plugins: editorPreset({
        selection: selectionPlugin({ range: undefined }),
        snapping: snappingPlugin({ px: undefined, sources: undefined }),
      }),
      bindings: [{ key: 'x', command: 'selectAll', repeat: undefined }],
      lists: {
        constraints: [
          durationConstraint({ min: undefined, max: undefined }),
          boundsConstraint({ start: undefined, end: undefined }),
        ],
      },
    });

    expect(timeline.state.config.get().plugins.length).toBe(6);
  });
});
