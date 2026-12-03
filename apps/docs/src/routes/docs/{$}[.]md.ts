import { createFileRoute } from '@tanstack/react-router';
import { serveAgentFile } from '../../lib/agents';

/**
 * The Markdown of a docs page below `/docs`, `<url>.md`. Without this route, the page route `/docs/$` would match the
 * file. `/docs.md` is served by `/{$}.md`.
 */
export const Route = createFileRoute('/docs/{$}.md')({
  server: { handlers: { GET: ({ request }) => serveAgentFile(request) } },
});
