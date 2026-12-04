import { frames, type Item, milliseconds, Timeline, type TimeModel } from '@timelined/react';
import { editorPreset } from '@timelined/react/presets';
import { useState } from 'react';
import { items, tracks } from '../../demos/data';
import { DemoTimeline } from '../../demos/demo-timeline';
import { PlayControls } from '../../demos/play-controls';

const plugins = editorPreset();

/** The TimeModels to pick from. The times of the Items are in its unit, so they are converted from the ms of `data`. */
const models: { name: string; model: () => TimeModel }[] = [
  { name: 'Milliseconds', model: () => milliseconds() },
  { name: '24 fps', model: () => frames({ fps: 24 }) },
  { name: '30 fps', model: () => frames({ fps: 30 }) },
];

function inUnitsOf(model: TimeModel): Item[] {
  const convert = (ms: number): number => Math.round(model.fromSeconds(ms / 1000));
  return items.map(item => ({
    ...item,
    start: convert(item.start),
    ...(item.duration === undefined ? {} : { duration: convert(item.duration) }),
  }));
}

/** A Timeline with a TimeModel to pick: its unit, its steps and the labels of its Ruler. */
export function TimeModelsDemo() {
  const [index, setIndex] = useState(0);
  const [model] = useState(() => models.map(each => each.model()));
  const timeModel = model[index] ?? milliseconds();
  return (
    <div className="demo not-prose">
      {/* The TimeModel is read once, so a new one is a new Timeline. */}
      <Timeline.Provider
        key={index}
        defaultItems={inUnitsOf(timeModel)}
        defaultTracks={tracks}
        plugins={plugins}
        timeModel={timeModel}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="demo-toolbar">
            {models.map((each, at) => (
              <button key={each.name} type="button" aria-pressed={at === index} onClick={() => setIndex(at)}>
                {each.name}
              </button>
            ))}
          </div>
          <PlayControls />
        </div>
        {/* The same 100 px per second in every unit. */}
        <DemoTimeline playhead zoom={100 / timeModel.fromSeconds(1)} />
      </Timeline.Provider>
    </div>
  );
}
