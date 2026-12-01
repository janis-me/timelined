import type { ComponentType } from 'react';
import { Audio } from './pages/Audio';
import { Basics } from './pages/Basics';
import { Keyframes } from './pages/Keyframes';
import { Player } from './pages/Player';
import { Rules } from './pages/Rules';
import { SnappingLab } from './pages/SnappingLab';
import { Stress } from './pages/Stress';
import { Styling } from './pages/Styling';
import { VideoEditor } from './pages/VideoEditor';

export interface Example {
  /** The path of the page, `/<slug>`. */
  slug: string;
  name: string;
  about: string;
  Page: ComponentType;
}

/** Every example page, in the order of the nav. Routed by `routes/$example.tsx`. */
export const examples: Example[] = [
  { slug: 'basics', name: 'Basics', about: 'Select, add, move and remove Items, with controlled data.', Page: Basics },
  {
    slug: 'video',
    name: 'Video editor',
    about: 'Clips in frames: trim, split, snap, titles on their own Track.',
    Page: VideoEditor,
  },
  { slug: 'audio', name: 'Audio', about: 'Regions that play a part of a recording, trimmed and split.', Page: Audio },
  { slug: 'keyframes', name: 'Keyframes', about: 'An animation timeline with a Track per property.', Page: Keyframes },
  { slug: 'rules', name: 'Rules', about: 'Item options and Constraints, each one on a switch.', Page: Rules },
  {
    slug: 'snapping',
    name: 'Snapping lab',
    about: 'Snap sources, priorities and the snap distance.',
    Page: SnappingLab,
  },
  {
    slug: 'styling',
    name: 'Styling',
    about: 'The same Timeline in two looks, from components and CSS.',
    Page: Styling,
  },
  {
    slug: 'player',
    name: 'Player',
    about: 'A read-only Timeline with chapters that follows the playback.',
    Page: Player,
  },
  { slug: 'stress', name: 'Stress test', about: 'Up to a million Items, with timings.', Page: Stress },
];
