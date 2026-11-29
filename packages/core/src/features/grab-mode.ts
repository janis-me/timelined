import type { KeyMode } from '../bindings';

/** The writes that grab Plugins gave `setPreview`, so the grab mode knows a Preview of a grab from any other. */
export const grabWrites: WeakSet<object> = new WeakSet();

/** The grab mode: on while the Preview is one that keys grabbed. It has the keys while it is on. */
export const grabMode: KeyMode = {
  active: ({ timeline }) => {
    const write = timeline.state.preview.get()?.write;
    return write !== undefined && grabWrites.has(write);
  },
  exclusive: true,
};
