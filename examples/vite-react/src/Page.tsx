import { type ReactNode, useSyncExternalStore } from 'react';
import { App } from './App';
import { Stress } from './Stress';

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** The stress test is at `#stress`, the example at every other address. */
export function Page(): ReactNode {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  return hash === '#stress' ? <Stress /> : <App />;
}
