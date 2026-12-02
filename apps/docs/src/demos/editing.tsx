import { type Constraint, Timeline } from '@timelined/react';
import { durationConstraint, editingPlugin, selectionPlugin } from '@timelined/react/presets';
import { useMemo, useState } from 'react';
import { Controls, Slider } from './controls';
import { items, tracks } from './data';
import { DemoTimeline } from './demo-timeline';

const plugins = [selectionPlugin(), editingPlugin()];

/** Drag, trim and the keys of the editing Plugin. The selection Plugin is there to pick what to edit. */
export function EditingDemo() {
  const [min, setMin] = useState(100);
  // #region plugins
  // The Constraints of the Plugins, with the one that keeps the shortest an Item can be replaced.
  const constraints = useMemo(
    () => (current: readonly Constraint[]) =>
      current.map(constraint => (constraint.key === 'duration' ? durationConstraint({ min }) : constraint)),
    [min],
  );
  // #endregion plugins
  return (
    <div className="demo not-prose">
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins} constraints={constraints}>
        <DemoTimeline resizable />
      </Timeline.Provider>
      <Controls>
        <Slider label="Shortest Item" value={min} min={100} max={1500} step={100} unit=" ms" onChange={setMin} />
      </Controls>
    </div>
  );
}
