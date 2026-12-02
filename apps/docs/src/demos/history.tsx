import { Timeline, useValue } from '@timelined/react';
import { editingPlugin, type HistoryPlugin, historyPlugin, selectionPlugin } from '@timelined/react/presets';
import { useMemo, useState } from 'react';
import { Controls, Slider } from './controls';
import { items, tracks } from './data';
import { DemoTimeline } from './demo-timeline';

function UndoButtons({ history }: { history: HistoryPlugin }) {
  const { canUndo, canRedo } = useValue(history.state);
  return (
    <div className="demo-toolbar">
      <button type="button" disabled={!canUndo} onClick={() => history.undo()}>
        Undo
      </button>
      <button type="button" disabled={!canRedo} onClick={() => history.redo()}>
        Redo
      </button>
    </div>
  );
}

/** Move or trim the clips, then undo and redo, with the buttons or Cmd or Ctrl and Z. */
export function HistoryDemo() {
  const [limit, setLimit] = useState(100);
  const [groupWithin, setGroupWithin] = useState(500);
  // #region plugins
  // One per Timeline: a history belongs to one. New options make a new, empty one.
  const history = useMemo(() => historyPlugin({ limit, groupWithin }), [limit, groupWithin]);
  const plugins = useMemo(() => [selectionPlugin(), editingPlugin(), history], [history]);
  // #endregion plugins
  return (
    <div className="demo not-prose">
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
        <UndoButtons history={history} />
        <DemoTimeline resizable />
      </Timeline.Provider>
      <Controls>
        <Slider label="limit" value={limit} min={1} max={100} onChange={setLimit} />
        <Slider
          label="groupWithin"
          value={groupWithin}
          min={0}
          max={2000}
          step={100}
          unit=" ms"
          onChange={setGroupWithin}
        />
      </Controls>
    </div>
  );
}
