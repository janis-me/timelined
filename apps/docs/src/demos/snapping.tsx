import { Timeline } from '@timelined/react';
import { editingPlugin, selectionPlugin, snappingPlugin } from '@timelined/react/presets';
import { useMemo, useState } from 'react';
import { Controls, Slider, Switch } from './controls';
import { items, tracks } from './data';
import { DemoTimeline } from './demo-timeline';

/** Drag a clip near the edge of another, with the Plugin on and off. */
export function SnappingDemo() {
  const [snapping, setSnapping] = useState(true);
  const [snapPx, setSnapPx] = useState(8);
  // #region plugins
  const plugins = useMemo(
    () => (snapping ? [selectionPlugin(), editingPlugin(), snappingPlugin()] : [selectionPlugin(), editingPlugin()]),
    [snapping],
  );
  // #endregion plugins
  return (
    <div className="demo not-prose">
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
        <DemoTimeline resizable snapPx={snapPx} />
      </Timeline.Provider>
      <Controls>
        <Switch label="snapping" checked={snapping} onChange={setSnapping} />
        <Slider label="snapPx (View)" value={snapPx} min={0} max={40} unit=" px" onChange={setSnapPx} />
      </Controls>
    </div>
  );
}
