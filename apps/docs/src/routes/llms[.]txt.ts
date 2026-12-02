import { createFileRoute } from '@tanstack/react-router';
import { serveAgentFile } from '../lib/agents';

/** The index for agents: every page, with a link to its `.md` file. */
export const Route = createFileRoute('/llms.txt')({
  server: { handlers: { GET: ({ request }) => serveAgentFile(request) } },
});
