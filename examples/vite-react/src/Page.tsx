import { type ReactNode, useSyncExternalStore } from 'react';
import { Audio } from './pages/Audio';
import { Basics } from './pages/Basics';
import { Player } from './pages/Player';
import { Stress } from './pages/Stress';
import { VideoEditor } from './pages/VideoEditor';

const pages = [
  { hash: '#basics', name: 'Basics', about: 'Select, add, move and remove Items, with controlled data.', Page: Basics },
  { hash: '#video', name: 'Video editor', about: 'Frames and timecode, clips, titles and markers.', Page: VideoEditor },
  { hash: '#audio', name: 'Audio', about: 'Regions with a waveform that stretches with the zoom.', Page: Audio },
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
