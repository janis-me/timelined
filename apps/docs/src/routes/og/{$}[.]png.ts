import { createFileRoute } from '@tanstack/react-router';
import { serveOgImage } from '../../lib/og';

/** The Open Graph image of a page, `/og/home.png` or `/og/docs/<slug>.png`, prerendered (`vite.config.ts`). */
export const Route = createFileRoute('/og/{$}.png')({
  server: { handlers: { GET: ({ params }) => serveOgImage(params._splat ?? '') } },
});
