import { createFileRoute } from '@tanstack/react-router';
import { createFromSource } from 'fumadocs-core/search/server';
import { source } from '../lib/source';

const search = createFromSource(source);

/** The search index, written once by the build; the search dialog downloads it and searches in the browser. */
export const Route = createFileRoute('/search.json')({
  server: { handlers: { GET: () => search.staticGET() } },
});
