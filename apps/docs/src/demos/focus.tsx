import { Timeline } from '@timelined/react';
import { focusPlugin, selectionPlugin } from '@timelined/react/presets';
import { useMemo, useState } from 'react';
import { Controls, Switch } from './controls';
import { items, tracks } from './data';
import { DemoTimeline } from './demo-timeline';

/** Arrow keys alone. With the selection Plugin, the focused Item is selected too. */
export function FocusDemo() {
  const [selection, setSelection] = useState(false);
  // #region plugins
  const plugins = useMemo(() => (selection ? [focusPlugin(), selectionPlugin()] : [focusPlugin()]), [selection]);
  // #endregion plugins
  return (
    <div className="demo not-prose">
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
        <DemoTimeline />
      </Timeline.Provider>
      <Controls>
        <Switch label="with selectionPlugin" checked={selection} onChange={setSelection} />
      </Controls>
    </div>
  );
}
