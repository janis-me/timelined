import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { mountRegistered } from './fixtures/mount';

/** A name for the test title, the markup, and the selector of the element in it to click. */
const controls: [name: string, html: string, hit: string][] = [
  ['a button', '<button type="button">Mute</button>', 'button'],
  ['a link with an address', '<a href="#">Open</a>', 'a'],
  ['an input', '<input type="checkbox" />', 'input'],
  ['a select', '<select><option>One</option></select>', 'select'],
  ['a textarea', '<textarea></textarea>', 'textarea'],
  ['a label', '<label>Loop</label>', 'label'],
  ['the summary of a details element', '<details><summary>More</summary></details>', 'summary'],
  ['an editable element', '<span contenteditable="true">Name</span>', 'span'],
];

function elementFrom(html: string): HTMLElement {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content.firstElementChild as HTMLElement;
}

describe('a native click on a control of the app inside an Item element', () => {
  it.for(controls)('does not select the Item when the control is %s', async ([, html, hit]) => {
    const { timeline, a } = mountRegistered();
    a.innerHTML = html;

    await userEvent.click(a.querySelector(hit) as HTMLElement);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });

  it('does not select the Item when it hits a child of the control', async () => {
    const { timeline, a } = mountRegistered();
    const control = elementFrom('<button type="button"><span>Mute</span></button>');
    a.append(control);

    await userEvent.click(control.firstElementChild as HTMLElement);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });
});

describe('a native click on a control of the app in a lane, outside every Item', () => {
  it('does not clear the Selection', async () => {
    const { timeline, lane } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });
    const control = elementFrom('<button type="button" style="position: absolute; bottom: 0; right: 0">Add</button>');
    lane.append(control);

    await userEvent.click(control);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });
});

describe('a native click on an element inside an Item element that is not a control', () => {
  it('selects the Item when the element is a link without an address', async () => {
    const { timeline, a } = mountRegistered();
    const link = elementFrom('<a>Intro</a>');
    a.append(link);

    await userEvent.click(link);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });

  it('selects the Item when the element has editing turned off', async () => {
    const { timeline, a } = mountRegistered();
    const name = elementFrom('<span contenteditable="FALSE">Intro</span>');
    a.append(name);

    await userEvent.click(name);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });
});

describe('a native click on an Item element that is itself a button', () => {
  it('selects the Item', async () => {
    const { timeline, dom, lane } = mountRegistered();
    const button = elementFrom('<button type="button" style="position: absolute; bottom: 0">Clip</button>');
    lane.append(button);
    dom.item('a', button);

    await userEvent.click(button);

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: ['a'] });
  });
});

describe('a native click on the empty part of a lane that is itself a control', () => {
  it('clears the Selection', async () => {
    const { timeline, lane } = mountRegistered();
    timeline.commands.select({ ids: ['a'] });
    lane.setAttribute('contenteditable', 'true');

    await userEvent.click(lane, { position: { x: 350, y: 50 } });

    expect(timeline.state.selection.get()).toEqual({ kind: 'item', ids: [] });
  });
});
