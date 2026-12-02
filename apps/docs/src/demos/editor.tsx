import { Timeline } from '@timelined/react';
import { type EditorPresetOptions, editorPreset } from '@timelined/react/presets';
import { useMemo, useState } from 'react';
import { Controls, Switch } from './controls';
import { items, tracks } from './data';
import { DemoTimeline } from './demo-timeline';
import { PlayControls } from './play-controls';

const slots = ['selection', 'focus', 'editing', 'grab', 'playback', 'snapping'] as const;

type Slot = (typeof slots)[number];

/** A Timeline with the Plugins of `editorPreset()`. With `controls`, a switch for each of its slots. */
export function EditorDemo({ controls = false }: { controls?: boolean }) {
  const [on, setOn] = useState<Record<Slot, boolean>>({
    selection: true,
    focus: true,
    editing: true,
    grab: true,
    playback: true,
    snapping: true,
  });
  // #region plugins
  // A slot that is off is `false`: the preset leaves its Plugin out.
  const plugins = useMemo(() => {
    const options: EditorPresetOptions = {};
    for (const slot of slots) {
      if (!on[slot]) {
        options[slot] = false;
      }
    }
    return editorPreset(options);
  }, [on]);
  // #endregion plugins
  return (
    <div className="demo not-prose">
      <Timeline.Provider defaultItems={items} defaultTracks={tracks} plugins={plugins}>
        {on.playback ? <PlayControls /> : null}
        <DemoTimeline playhead={on.playback} resizable={on.editing} />
      </Timeline.Provider>
      {controls ? (
        <Controls>
          {slots.map(slot => (
            <Switch
              key={slot}
              label={slot}
              checked={on[slot]}
              onChange={checked => setOn(current => ({ ...current, [slot]: checked }))}
            />
          ))}
        </Controls>
      ) : null}
    </div>
  );
}
