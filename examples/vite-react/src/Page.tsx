import { type ReactNode, useSyncExternalStore } from 'react';
import { Audio } from './pages/Audio';
import { Basics } from './pages/Basics';
import { Keyframes } from './pages/Keyframes';
import { Player } from './pages/Player';
import { Rules } from './pages/Rules';
import { SnappingLab } from './pages/SnappingLab';
import { Stress } from './pages/Stress';
import { Styling } from './pages/Styling';
import { VideoEditor } from './pages/VideoEditor';

const pages = [
  { hash: '#basics', name: 'Basics', about: 'Select, add, move and remove Items, with controlled data.', Page: Basics },
  {
    hash: '#video',
    name: 'Video editor',
    about: 'Clips in frames: trim, split, snap, titles on their own Track.',
    Page: VideoEditor,
  },
  { hash: '#audio', name: 'Audio', about: 'Regions that play a part of a recording, trimmed and split.', Page: Audio },
  { hash: '#keyframes', name: 'Keyframes', about: 'An animation timeline with a Track per property.', Page: Keyframes },
  { hash: '#rules', name: 'Rules', about: 'Item options and Constraints, each one on a switch.', Page: Rules },
  {
    hash: '#snapping',
    name: 'Snapping lab',
    about: 'Snap sources, priorities and the snap distance.',
    Page: SnappingLab,
  },
  {
    hash: '#styling',
    name: 'Styling',
    about: 'The same Timeline in two looks, from components and CSS.',
    Page: Styling,
  },
  {
    hash: '#player',
    name: 'Player',
    about: 'A read-only Timeline with chapters that follows the playback.',
    Page: Player,
  },
  { hash: '#stress', name: 'Stress test', about: 'Up to a million Items, with timings.', Page: Stress },
];

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function Home(): ReactNode {
  return (
    <main>
      <h1>timelined</h1>
      <p>
        Examples of what the toolkit can be used for. Each page is one file in <code>src/pages</code>.
      </p>
      <ul className="pages">
        {pages.map(page => (
          <li key={page.hash}>
            <a href={page.hash}>{page.name}</a>: {page.about}
          </li>
        ))}
      </ul>
    </main>
  );
}

/** Shows the page of the address, with links to the others above it. */
export function Page(): ReactNode {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  const current = pages.find(page => page.hash === hash);
  return (
    <>
      <nav className="nav" aria-label="Examples">
        <a href="#home">timelined</a>
        {pages.map(page => (
          <a key={page.hash} href={page.hash} aria-current={page === current ? 'page' : undefined}>
            {page.name}
          </a>
        ))}
      </nav>
      {current ? <current.Page /> : <Home />}
    </>
  );
}
