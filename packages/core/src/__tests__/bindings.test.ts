import { describe, expect, it } from 'vitest';
import { type Binding, findBinding } from '../bindings';
import { createTimeline } from '../timeline';
import { createView } from '../view';

const press = { key: 'x', shift: false, alt: false, mod: false, repeat: false };

describe('findBinding', () => {
  it('takes every Binding as usable when it is given no filter', () => {
    const timeline = createTimeline();
    const bindings: Binding[] = [{ key: 'x', command: 'first' }];

    expect(findBinding(bindings, press, { timeline, view: createView(timeline) })?.command).toBe('first');
  });
});
