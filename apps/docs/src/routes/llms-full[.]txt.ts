import { createFileRoute } from '@tanstack/react-router';
import { serveAgentFile } from '../lib/agents';

/** Every page as Markdown, in one file. */
export const Route = createFileRoute('/llms-full.txt')({
  server: { handlers: { GET: ({ request }) => serveAgentFile(request) } },
});
