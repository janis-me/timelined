import { Timeline } from '@timelined/react';
import { editingPlugin, selectionPlugin, snappingPlugin } from '@timelined/react/presets';
import { useMemo, useState } from 'react';
import { Controls, Slider, Switch } from './controls';
import { items, tracks } from './data';
import { DemoTimeline } from './demo-timeline';

// Made once: only the snapping Plugin is made again, for each distance.
const others = [selectionPlugin(), editingPlugin()];

/** Drag a clip near the edge of another, with the Plugin on and off. */
export function SnappingDemo() {
  const [snapping, setSnapping] = useState(true);
  const [px, setPx] = useState(8);
  // #region plugins
  const plugins = useMemo(() => (snapping ? [...others, snappingPlugin({ px })] : others), [snapping, px]);
  // #endregion plugins
  return (
    <div className="demo not-prose">
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
        <DemoTimeline />
      </Timeline.Provider>
      <Controls>
        <Switch label="snapping" checked={snapping} onChange={setSnapping} />
        <Slider label="px" value={px} min={0} max={40} unit=" px" onChange={setPx} />
      </Controls>
    </div>
  );
}
