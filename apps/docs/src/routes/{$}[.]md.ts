import { createFileRoute } from '@tanstack/react-router';
import { serveAgentFile } from '../lib/agents';

/** The Markdown of a page, `<url>.md` (`/index.md` for `/`). */
export const Route = createFileRoute('/{$}.md')({
  server: { handlers: { GET: ({ request }) => serveAgentFile(request) } },
});
