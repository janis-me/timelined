import { frames, milliseconds, type Tick } from '@timelined/core';
import { describe, expect, it } from 'vitest';

function times(ticks: Tick[], level?: Tick['level']): number[] {
  return ticks.filter(tick => level === undefined || tick.level === level).map(tick => tick.time);
}

describe('the ticks of milliseconds()', () => {
  // At 0.1 px per ms a step of 50 ms is 5 px wide and a step of 100 ms is 10 px wide.
  const request = { start: 0, end: 1000, zoom: 0.1, minTickPx: 8, minLabelPx: 60 };

  it('are at the multiples of the smallest step that is wide enough', () => {
    expect(times(milliseconds().ticks(request))).toEqual([0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
  });

  it('are major at the multiples of the smallest step that is wide enough for a label', () => {
    expect(times(milliseconds().ticks(request), 'major')).toEqual([0, 1000]);
  });

  it('have a label when they are major', () => {
    expect(milliseconds().ticks(request).at(-1)).toStrictEqual({ time: 1000, level: 'major', label: '0:01' });
  });

  it('have no label when they are minor', () => {
    expect(milliseconds().ticks(request)[1]).toStrictEqual({ time: 100, level: 'minor' });
  });

  it('lie inside the requested range', () => {
    expect(times(milliseconds().ticks({ ...request, start: 250, end: 450 }))).toEqual([300, 400]);
  });

  it('continue before time 0', () => {
    expect(times(milliseconds().ticks({ ...request, start: -250, end: 50 }))).toEqual([-200, -100, 0]);
  });

  it('are major at a step that is a multiple of the minor step', () => {
    // The minor step is 200 ms. 500 ms is wide enough for a label, but is not a multiple of 200 ms.
    const ticks = milliseconds().ticks({ start: 0, end: 2000, zoom: 0.05, minTickPx: 8, minLabelPx: 20 });

    expect(times(ticks, 'major')).toEqual([0, 1000, 2000]);
  });

  it('show milliseconds in the label when the major step is shorter than a second', () => {
    const ticks = milliseconds().ticks({ start: 0, end: 100, zoom: 1, minTickPx: 8, minLabelPx: 60 });

    expect(ticks.at(-1)?.label).toBe('0:00.100');
  });

  it('have a label with a minus sign before time 0', () => {
    expect(milliseconds().ticks({ ...request, start: -1000, end: -1000 })[0]?.label).toBe('-0:01');
  });

  it('use ten times the largest step, as often as needed, when no step is wide enough', () => {
    // The largest step is one day, 86,400,000 ms. A hundred days are 8.64 px wide here.
    const ticks = milliseconds().ticks({ start: 0, end: 2e10, zoom: 1e-9, minTickPx: 8, minLabelPx: 8 });

    expect(times(ticks)).toEqual([0, 8_640_000_000, 17_280_000_000]);
  });

  it('are returned for a request of 10,000 ticks', () => {
    const ticks = milliseconds().ticks({ start: 1, end: 10_000, zoom: 1, minTickPx: 1, minLabelPx: 60 });

    expect(ticks).toHaveLength(10_000);
  });

  it('throw for a request of more than 10,000 ticks', () => {
    const tooMany = { start: 0, end: 10_000, zoom: 1, minTickPx: 1, minLabelPx: 60 };

    expect(() => milliseconds().ticks(tooMany)).toThrow(expect.objectContaining({ code: 'too-many-ticks' }));
  });
});

describe('the format of milliseconds()', () => {
  it('is minutes, seconds and milliseconds', () => {
    expect(milliseconds().format(5250)).toBe('0:05.250');
  });

  it('starts with hours from one hour on', () => {
    expect(milliseconds().format(3_723_000)).toBe('1:02:03.000');
  });

  it('has a minus sign before time 0', () => {
    expect(milliseconds().format(-5250)).toBe('-0:05.250');
  });
});

describe('the ticks of frames()', () => {
  // At 4 px per frame a step of 2 frames is 8 px wide.
  const request = { start: 0, end: 60, zoom: 4, minTickPx: 8, minLabelPx: 60 };

  it('are at steps that divide the frame rate', () => {
    expect(times(frames({ fps: 30 }).ticks({ ...request, end: 10 }))).toEqual([0, 2, 4, 6, 8, 10]);
  });

  it('are major at whole seconds when a shorter step is not a multiple of the minor step', () => {
    // 15 frames are 60 px wide, but 15 is not a multiple of 2.
    expect(times(frames({ fps: 30 }).ticks(request), 'major')).toEqual([0, 30, 60]);
  });

  it('have a timecode as label', () => {
    expect(frames({ fps: 30 }).ticks(request).at(-1)).toStrictEqual({ time: 60, level: 'major', label: '0:00:02:00' });
  });
});

describe('the format of frames()', () => {
  it('is hours, minutes, seconds and frames', () => {
    expect(frames({ fps: 30 }).format(75)).toBe('0:00:02:15');
  });
});
