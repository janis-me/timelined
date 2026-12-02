import type { Item, Track } from '@timelined/react';

export const tracks: Track[] = [{ id: 'video' }, { id: 'audio' }];

export const trackNames: Record<string, string> = { video: 'Video', audio: 'Audio' };

export const items: Item[] = [
  { id: 'intro', trackId: 'video', start: 0, duration: 1500, label: 'Intro' },
  { id: 'scene', trackId: 'video', start: 2000, duration: 2500, label: 'Scene' },
  { id: 'voice', trackId: 'audio', start: 500, duration: 3000, label: 'Voice' },
];
