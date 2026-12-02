import { Timeline } from '@timelined/react';
import { editingPlugin, overwritePlugin, selectionPlugin } from '@timelined/react/presets';
import { useMemo, useState } from 'react';
import { Controls, Switch } from './controls';
import { items, tracks } from './data';
import { DemoTimeline } from './demo-timeline';

/** Drop Scene onto Intro, with the Plugin on and off. */
export function OverwriteDemo() {
  const [overwrite, setOverwrite] = useState(true);
  // #region plugins
  const plugins = useMemo(
    () => (overwrite ? [selectionPlugin(), editingPlugin(), overwritePlugin()] : [selectionPlugin(), editingPlugin()]),
    [overwrite],
  );
  // #endregion plugins
  return (
    <div className="demo not-prose">
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
        <DemoTimeline resizable />
      </Timeline.Provider>
      <Controls>
        <Switch label="overwrite" checked={overwrite} onChange={setOverwrite} />
      </Controls>
    </div>
  );
}
