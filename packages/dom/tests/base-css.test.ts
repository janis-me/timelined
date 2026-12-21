import { editorPreset } from '@timelined/presets';
import '@timelined/dom/base.css';
import { createTimeline, createView } from '@timelined/core';
import { createViewDom } from '@timelined/dom';
import { describe, expect, it } from 'vitest';

function part(name: string): HTMLElement {
  const element = document.createElement('div');
  element.dataset.timelined = name;
  return element;
}

describe('with base.css', () => {
  it('a Point is centered on its time', () => {
    const view = createView(createTimeline({ plugins: editorPreset(), defaultItems: [{ id: 'marker', start: 2000 }] }));
    const dom = createViewDom(view);
    const root = part('root');
    const lane = part('track-lane');
    const item = part('item');
    item.dataset.point = '';
    item.style.width = '20px';
    lane.style.cssText = 'width: 500px; height: 40px';
    lane.append(item);
    root.append(lane);
    document.body.replaceChildren(root);

    dom.item('marker', item);
    dom.root(root);

    const itemBox = item.getBoundingClientRect();
    expect(itemBox.left - lane.getBoundingClientRect().left).toBe(190);
    expect(itemBox.width).toBe(20);
  });

  it('the text of an Item is not selected by a Shift-click, which selects Items', () => {
    const item = part('item');
    document.body.replaceChildren(item);

    expect(getComputedStyle(item).userSelect).toBe('none');
  });

  it('a field inside an Item keeps its text selection', () => {
    const item = part('item');
    const field = document.createElement('input');
    item.append(field);
    document.body.replaceChildren(item);

    expect(getComputedStyle(field).userSelect).toBe('text');
  });

  it('an Item is on screen where its geometry says, measured from the left edge of its lane', () => {
    const view = createView(
      createTimeline({ plugins: editorPreset(), defaultItems: [{ id: 'a', start: 2000, duration: 1000 }] }),
    );
    const dom = createViewDom(view);
    const root = part('root');
    const lane = part('track-lane');
    const item = part('item');
    lane.style.cssText = 'margin-left: 30px; width: 500px; height: 40px';
    lane.append(item);
    root.append(lane);
    document.body.replaceChildren(root);

    dom.item('a', item);
    dom.trackLane(undefined, lane);
    dom.root(root);

    const laneBox = lane.getBoundingClientRect();
    const itemBox = item.getBoundingClientRect();
    expect(itemBox.left - laneBox.left).toBe(200);
    expect(itemBox.width).toBe(100);
    expect(itemBox.height).toBe(40);
  });

  it('an Item of a Preview is above an Item after it in the lane', () => {
    const lane = part('track-lane');
    lane.style.cssText = 'position: relative; width: 500px; height: 40px';
    const dragged = part('item');
    dragged.dataset.dragging = '';
    dragged.style.width = '100px';
    const after = part('item');
    after.style.width = '100px';
    lane.append(dragged, after);
    document.body.replaceChildren(lane);
    const box = lane.getBoundingClientRect();

    expect(document.elementFromPoint(box.left + 50, box.top + 20)).toBe(dragged);
  });

  it('a selected Item is above an Item after it in the lane', () => {
    const lane = part('track-lane');
    lane.style.cssText = 'position: relative; width: 500px; height: 40px';
    const selected = part('item');
    selected.dataset.selected = '';
    selected.style.width = '100px';
    const after = part('item');
    after.style.width = '100px';
    lane.append(selected, after);
    document.body.replaceChildren(lane);
    const box = lane.getBoundingClientRect();

    expect(document.elementFromPoint(box.left + 50, box.top + 20)).toBe(selected);
  });

  it('an Item of a Preview is above a selected Item after it in the lane', () => {
    const lane = part('track-lane');
    lane.style.cssText = 'position: relative; width: 500px; height: 40px';
    const dragged = part('item');
    dragged.dataset.dragging = '';
    dragged.style.width = '100px';
    const selected = part('item');
    selected.dataset.selected = '';
    selected.style.width = '100px';
    lane.append(dragged, selected);
    document.body.replaceChildren(lane);
    const box = lane.getBoundingClientRect();

    expect(document.elementFromPoint(box.left + 50, box.top + 20)).toBe(dragged);
  });

  it('a Playhead that is far after the visible times does not make the page wider', () => {
    const timeline = createTimeline({ plugins: editorPreset() });
    const view = createView(timeline);
    const dom = createViewDom(view);
    const root = part('root');
    const playhead = part('playhead');
    playhead.style.width = '2px';
    root.style.cssText = 'width: 400px; height: 40px';
    root.append(playhead);
    document.body.replaceChildren(root);
    dom.playhead(playhead);
    dom.root(root);
    view.setWidth(400);

    timeline.commands.seek({ time: 1_000_000 });

    expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
  });
});

function trackWithHeader(header: boolean): { root: HTMLElement; lane: HTMLElement } {
  const root = part('root');
  const track = part('track');
  const lane = part('track-lane');
  root.style.width = '500px';
  if (header) {
    track.append(part('track-header'));
  }
  track.append(lane);
  root.append(track);
  document.body.replaceChildren(root);
  return { root, lane };
}

describe('the header column with base.css', () => {
  it('has a width of its own when a Track has a header', () => {
    const { root, lane } = trackWithHeader(true);

    expect(lane.getBoundingClientRect().left - root.getBoundingClientRect().left).toBe(150);
  });

  it('is not there when no Track has a header', () => {
    const { root, lane } = trackWithHeader(false);

    expect(lane.getBoundingClientRect().left - root.getBoundingClientRect().left).toBe(0);
  });

  it('is not there without a header, even when --tl-header-width is set', () => {
    const { root, lane } = trackWithHeader(false);
    root.style.setProperty('--tl-header-width', '80px');

    expect(lane.getBoundingClientRect().left - root.getBoundingClientRect().left).toBe(0);
  });

  it('is as wide as --tl-header-width on an element around the root', () => {
    const { root, lane } = trackWithHeader(true);
    document.body.style.setProperty('--tl-header-width', '80px');

    try {
      expect(lane.getBoundingClientRect().left - root.getBoundingClientRect().left).toBe(80);
    } finally {
      document.body.style.removeProperty('--tl-header-width');
    }
  });

  it('does not follow the width of a header', () => {
    const { root, lane } = trackWithHeader(true);
    const header = root.querySelector<HTMLElement>('[data-timelined="track-header"]');
    header?.append(Object.assign(document.createElement('div'), { style: 'width: 400px' }));

    expect(lane.getBoundingClientRect().left - root.getBoundingClientRect().left).toBe(150);
  });
});

describe('a ResizeHandle with base.css', () => {
  function itemWithHandle(edge: 'start' | 'end'): { item: HTMLElement; handle: HTMLElement } {
    const lane = part('track-lane');
    const item = part('item');
    const handle = part('resize-handle');
    handle.dataset.edge = edge;
    lane.style.cssText = 'width: 500px; height: 40px';
    item.style.width = '100px';
    item.append(handle);
    lane.append(item);
    document.body.replaceChildren(lane);
    return { item, handle };
  }

  it('is inside the Item at its start, 8 px wide and as high as the Item', () => {
    const { item, handle } = itemWithHandle('start');

    const itemBox = item.getBoundingClientRect();
    const handleBox = handle.getBoundingClientRect();
    expect([handleBox.left - itemBox.left, handleBox.width, handleBox.height]).toEqual([0, 8, 40]);
  });

  it('is inside the Item at its end', () => {
    const { item, handle } = itemWithHandle('end');

    expect(item.getBoundingClientRect().right - handle.getBoundingClientRect().right).toBe(0);
  });

  it('is at most half as wide as a narrow Item, so both handles stay inside it and apart', () => {
    const { item, handle } = itemWithHandle('end');
    item.style.width = '6px';

    const itemBox = item.getBoundingClientRect();
    const handleBox = handle.getBoundingClientRect();
    expect([handleBox.width, handleBox.left >= itemBox.left]).toEqual([3, true]);
  });

  it('is shown at an edge that the Item says a resize can move', () => {
    const { item, handle } = itemWithHandle('start');
    item.dataset.resizable = 'start';

    expect(getComputedStyle(handle).visibility).toBe('visible');
  });

  it('is hidden at an edge that the Item does not say a resize can move, so a press there takes the Item', () => {
    const { item, handle } = itemWithHandle('start');
    item.dataset.resizable = 'end';

    expect(getComputedStyle(handle).visibility).toBe('hidden');
  });

  it('is hidden while the Item says nothing about a resize, as without the editing Plugin', () => {
    const { handle } = itemWithHandle('end');

    expect(getComputedStyle(handle).visibility).toBe('hidden');
  });

  it('is as wide as --tl-handle-size', () => {
    const { handle } = itemWithHandle('end');
    handle.style.setProperty('--tl-handle-size', '12px');

    expect(handle.getBoundingClientRect().width).toBe(12);
  });
});

describe('a snap guide with base.css', () => {
  it('starts where the lanes start, after the header column', () => {
    const root = part('root');
    const track = part('track');
    const guide = part('snap-guide');
    root.style.cssText = 'width: 500px; --tl-header-width: 100px';
    track.append(part('track-header'), part('track-lane'));
    root.append(track, guide);
    document.body.replaceChildren(root);

    expect(guide.getBoundingClientRect().left - root.getBoundingClientRect().left).toBe(100);
  });

  it('is not shown while it is marked as hidden', () => {
    const guide = part('snap-guide');
    guide.dataset.hidden = '';
    document.body.replaceChildren(guide);

    expect(getComputedStyle(guide).display).toBe('none');
  });
});

describe('an announcer with base.css', () => {
  it('takes no room on the page, and is not hidden from screen readers', () => {
    const announcer = part('announcer');
    announcer.textContent = 'Dropped.';
    document.body.replaceChildren(announcer);

    const box = announcer.getBoundingClientRect();
    expect([box.width, box.height, getComputedStyle(announcer).display]).toEqual([1, 1, 'block']);
  });
});

describe('what the browser does with a finger, with base.css', () => {
  function selectedItemWithHandle(selected: boolean): HTMLElement {
    const lane = part('track-lane');
    const item = part('item');
    const handle = part('resize-handle');
    handle.dataset.edge = 'end';
    if (selected) {
      item.dataset.selected = '';
    }
    item.append(handle);
    lane.append(item);
    document.body.replaceChildren(lane);
    return handle;
  }

  it('scrolls the page up and down from a lane, and does nothing else there', () => {
    const lane = part('track-lane');
    document.body.replaceChildren(lane);

    expect(getComputedStyle(lane).touchAction).toBe('pan-y');
  });

  it('scrolls the page up and down from the Ruler, and does nothing else there', () => {
    const ruler = part('ruler');
    document.body.replaceChildren(ruler);

    expect(getComputedStyle(ruler).touchAction).toBe('pan-y');
  });

  it('does nothing on a handle of a selected Item, which a finger resizes from the press on', () => {
    expect(getComputedStyle(selectedItemWithHandle(true)).touchAction).toBe('none');
  });

  it('leaves a handle of an Item that is not selected to the lane, as a finger does not resize it', () => {
    expect(getComputedStyle(selectedItemWithHandle(false)).touchAction).toBe('auto');
  });
});
