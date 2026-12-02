import { createTimeline } from '@timelined/core';
import { describe, expect, it } from 'vitest';

describe('announce', () => {
  it('emits the text for screen readers as the announce event', () => {
    const timeline = createTimeline();
    const messages: string[] = [];
    timeline.on('announce', ({ message }) => messages.push(message));

    timeline.announce('Dropped.');

    expect(messages).toEqual(['Dropped.']);
  });

  it('emits nothing for an empty text', () => {
    const timeline = createTimeline();
    const messages: string[] = [];
    timeline.on('announce', ({ message }) => messages.push(message));

    timeline.announce('');

    expect(messages).toEqual([]);
  });
});
