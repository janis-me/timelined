import { Timeline } from '@timelined/react';
import { defaultSelectionRange, focusPlugin, type SelectionRange, selectionPlugin } from '@timelined/react/plugins';
import { useMemo, useState } from 'react';
import { Controls, Select } from './controls';
import { items, tracks } from './data';
import { DemoTimeline } from './demo-timeline';

const ranges = {
  default: defaultSelectionRange,
  track: ({ from, to, timeline }) =>
    from.trackId === to.trackId
      ? timeline
          .queryRange(from.trackId, Math.min(from.start, to.start), Math.max(from.start, to.start))
          .map(item => item.id)
      : [from.id, to.id],
  ends: ({ from, to }) => [from.id, to.id],
} satisfies Record<string, SelectionRange>;

const rangeNames: Record<keyof typeof ranges, string> = {
  default: 'Time span on every Track between',
  track: 'Same Track only',
  ends: 'The two Items only',
};

/** Click, Shift-click and Mod-click. The focus Plugin is there for the keys. */
export function SelectionDemo() {
  const [range, setRange] = useState<keyof typeof ranges>('default');
  // #region plugins
  const plugins = useMemo(() => [selectionPlugin({ range: ranges[range] }), focusPlugin()], [range]);
  // #endregion plugins
  return (
    <div className="demo not-prose">
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
        <DemoTimeline />
      </Timeline.Provider>
      <Controls>
        <Select label="range" value={range} options={rangeNames} onChange={setRange} />
      </Controls>
    </div>
  );
}
