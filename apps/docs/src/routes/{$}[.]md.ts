import { createFileRoute } from '@tanstack/react-router';
import { serveAgentFile } from '../lib/agents';

/** The Markdown of the first docs page, `/docs.md`. The others are below `/docs`, in `docs/{$}[.]md.ts`. */
export const Route = createFileRoute('/{$}.md')({
  server: { handlers: { GET: ({ request }) => serveAgentFile(request) } },
});
