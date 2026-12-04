import { Timeline } from '@timelined/react';
import { editingPlugin, focusPlugin, grabPlugin, selectionPlugin } from '@timelined/react/plugins';
import { useState } from 'react';
import { Controls, Slider } from './controls';
import { items, tracks } from './data';
import { DemoTimeline } from './demo-timeline';

// #region plugins
// The grab steps what editing can change, and needs the focus and the selection to know what to grab.
const plugins = [selectionPlugin(), focusPlugin(), editingPlugin(), grabPlugin()];
// #endregion plugins

/** Arrow keys to an Item, Alt+Enter to grab it, arrows to step, Enter to drop. */
export function GrabDemo() {
  const [step, setStep] = useState(100);
  return (
    <div className="demo not-prose">
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
        <DemoTimeline step={step} />
      </Timeline.Provider>
      <Controls>
        <Slider label="step (View)" value={step} min={10} max={500} step={10} unit=" ms" onChange={setStep} />
      </Controls>
    </div>
  );
}
